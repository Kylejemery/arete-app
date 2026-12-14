import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, Text, TextInput, TouchableOpacity, View,
    type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { paywallRoute } from '@/lib/paywall';
import {
    AcademyError, SEMINAR_REPLY_MAX, getAcademySeminar, getAcademySeminarUnit, getCourseProgress, libraryReaderRoute, seminarUnitLocked, toRoman,
    type AcademySeminar, type AcademySeminarReading, type AcademySeminarUnit, type SeminarDialogueReply, type SessionStanding,
} from '@/lib/academyNative';
import { BODY, CARD, GOLD, MUTED, Prose, ReadCheck, WARM, academy as s } from '@/components/academy/AcademyUI';
import { seminarReadingKey, useReadingCheckoffs } from '@/hooks/useReadingCheckoffs';
import { goBack } from '@/lib/navigation';
import { nextPlace, placePercent, useDialoguePlaces, useDialogueReplies } from '@/hooks/useSeminarDialogue';

type Tab = 'reading' | 'seminar';

const PLACE_SAVE_MS = 1500;
const YOU = '#8ecae6';

/**
 * One seminar unit: the assigned readings, the written seminar between the
 * tutor and a student, then the quiz and the Proctor. The same unit the web
 * classroom shows, read through the Academy site.
 */
export default function SeminarUnitScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ courseId: string; unit: string }>();
    const courseId = params.courseId;
    const n = Number(params.unit);
    const [seminar, setSeminar] = useState<AcademySeminar | null>(null);
    const [data, setData] = useState<AcademySeminarUnit | null>(null);
    const [progress, setProgress] = useState<Record<number, SessionStanding>>({});
    const [error, setError] = useState<{ message: string; upgrade: boolean } | null>(null);
    const [tab, setTab] = useState<Tab>('reading');
    // Ticks are kept per unit, as session_progress keeps the quiz: course sem-NNN, session = unit number.
    const checkoffs = useReadingCheckoffs(courseId, n);
    // The member's place in the dialogue, and their replies to it (hooks/useSeminarDialogue.ts).
    const dialogue = useDialoguePlaces(courseId);
    const place = dialogue.places[n];
    const savePlace = dialogue.save;
    const replies = useDialogueReplies(courseId, n);
    const [composing, setComposing] = useState<{ turn: number; text: string; error: string | null } | null>(null);

    // Where each line sits in the scroll, to know which line the reader is on
    // and to bring them back to it. Nothing is saved until the reader drags the
    // page or picks up where they left off, so opening a unit never moves the
    // place back to the top.
    const scrollRef = useRef<ScrollView>(null);
    const transcriptY = useRef(0);
    const turnBoxes = useRef(new Map<number, { y: number; h: number }>());
    const armed = useRef(false);
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingPlace = useRef<{ current: number; reached: number } | null>(null);
    const [resumeTo, setResumeTo] = useState<number | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            const [sem, unit, p] = await Promise.all([
                getAcademySeminar(courseId), getAcademySeminarUnit(courseId, n), getCourseProgress(courseId),
            ]);
            setSeminar(sem);
            setData(unit);
            setProgress(p);
        } catch (e) {
            if (e instanceof AcademyError) setError({ message: e.message, upgrade: e.upgrade });
            else setError({ message: 'The Academy could not be reached.', upgrade: false });
        }
    }, [courseId, n]);

    // Re-read progress on return from the quiz.
    useFocusEffect(useCallback(() => { load(); }, [load]));

    const units = seminar?.units ?? [];
    const idx = units.findIndex(u => u.number === n);
    const prev = idx > 0 ? units[idx - 1] : null;
    const next = idx >= 0 ? units[idx + 1] ?? null : null;
    const admin = seminar?.admin === true;
    const nextLocked = next ? seminarUnitLocked(units, next.number, progress, admin) : true;
    const result = progress[n];

    // One numbered list of sources across the whole transcript, in order of first citation.
    const sources = useMemo(() => {
        const list: string[] = [];
        for (const t of data?.transcript?.turns ?? []) for (const c of t.cites) if (!list.includes(c)) list.push(c);
        return list;
    }, [data]);

    const go = (unit: number) => router.replace(`/seminars/${courseId}/${unit}` as any);

    const turnNumbers = useMemo(() => (data?.transcript?.turns ?? []).map(t => t.n), [data]);
    const version = data?.transcript?.version ?? null;
    const placeRef = useRef(place);
    useEffect(() => { placeRef.current = place; }, [place]);
    const resumable = !!place && placePercent(place) < 100 && turnNumbers.indexOf(place.lastTurn) > 0;

    const flushPlace = useCallback(() => {
        const at = pendingPlace.current;
        pendingPlace.current = null;
        if (!at || !armed.current) return;
        const next = nextPlace(placeRef.current, turnNumbers, at.current, at.reached, version);
        if (!next) return;
        const prev = placeRef.current;
        if (prev && prev.lastTurn === next.lastTurn && prev.furthestTurn === next.furthestTurn && prev.turnCount === next.turnCount) return;
        savePlace({ unitNumber: n, ...next });
    }, [turnNumbers, version, savePlace, n]);

    // Saved when the reader leaves the unit too.
    useEffect(() => () => {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        flushPlace();
    }, [flushPlace]);

    const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (tab !== 'seminar' || !turnNumbers.length) return;
        const top = e.nativeEvent.contentOffset.y;
        const bottom = top + e.nativeEvent.layoutMeasurement.height;
        let current = -1;
        let reached = -1;
        turnNumbers.forEach((tn, i) => {
            const box = turnBoxes.current.get(tn);
            if (!box) return;
            const y = transcriptY.current + box.y;
            if (current < 0 && y + box.h > top + 24) current = i;
            if (y + box.h * 0.4 < bottom) reached = i;
        });
        if (current < 0) return;
        pendingPlace.current = { current, reached: Math.max(current, reached) };
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(flushPlace, PLACE_SAVE_MS);
    }, [tab, turnNumbers, flushPlace]);

    // "Pick up where you left off": once the line has been laid out, scroll to it.
    useEffect(() => {
        if (resumeTo == null || tab !== 'seminar') return;
        let tries = 0;
        let timer: ReturnType<typeof setTimeout>;
        const attempt = () => {
            const box = turnBoxes.current.get(resumeTo);
            if (box) {
                armed.current = true;
                scrollRef.current?.scrollTo({ y: Math.max(0, transcriptY.current + box.y - 12), animated: true });
                setResumeTo(null);
            } else if (tries++ < 20) {
                timer = setTimeout(attempt, 100);
            } else {
                setResumeTo(null);
            }
        };
        timer = setTimeout(attempt, 50);
        return () => clearTimeout(timer);
    }, [resumeTo, tab]);

    const pickUp = () => {
        if (!place) return;
        setTab('seminar');
        setResumeTo(place.lastTurn);
    };

    const repliesByTurn = useMemo(() => {
        const m = new Map<number, SeminarDialogueReply[]>();
        for (const r of replies.replies) m.set(r.afterTurn, [...(m.get(r.afterTurn) ?? []), r]);
        return m;
    }, [replies.replies]);
    const tutorName = data?.transcript?.turns.find(t => t.tutor)?.speaker ?? 'Tutor';

    return (
        <SafeAreaView style={s.screen}>
            <View style={s.header}>
                <TouchableOpacity onPress={() => goBack('/courses')} style={s.headerButton} hitSlop={8} accessibilityLabel="Back">
                    <Ionicons name="chevron-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={s.headerTitle} numberOfLines={1}>
                    {seminar ? `${seminar.course.code} · Unit ${toRoman(n)}` : `Unit ${toRoman(n)}`}
                </Text>
                <View style={s.headerButton} />
            </View>

            {error ? (
                <View style={s.center}>
                    <Text style={[s.noticeText, { textAlign: 'center' }]}>{error.message}</Text>
                    {error.upgrade ? (
                        <TouchableOpacity style={[s.primaryButton, { alignSelf: 'stretch' }]} onPress={() => router.push(paywallRoute('academy_upgrade'))}>
                            <Text style={s.primaryButtonText}>Open with Arete Premium</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity onPress={load} hitSlop={8}><Text style={s.link}>Try again</Text></TouchableOpacity>
                    )}
                </View>
            ) : !data ? (
                <View style={s.center}><ActivityIndicator size="large" color={GOLD} /></View>
            ) : (
                <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView
                    ref={scrollRef}
                    contentContainerStyle={s.scroll}
                    keyboardShouldPersistTaps="handled"
                    onScroll={onScroll}
                    onScrollBeginDrag={() => { armed.current = true; }}
                    scrollEventThrottle={200}
                >
                    <Text style={s.kicker}>Unit {toRoman(n)}</Text>
                    <Text style={[s.cardTitle, { fontSize: 24, lineHeight: 31, marginTop: 6 }]}>{data.unit.title}</Text>
                    {result?.status === 'passed' ? (
                        <Text style={[s.meta, { marginTop: 6 }]}>
                            Quiz passed{typeof result.score === 'number' ? ` · ${Math.round(result.score)}%` : ''}
                        </Text>
                    ) : null}

                    {data.unit.objectives.length > 0 && (
                        <View style={[s.card, { marginTop: 16 }]}>
                            <Text style={s.kicker}>By the end of this unit</Text>
                            {data.unit.objectives.map((o, i) => (
                                <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                                    <Text style={{ color: GOLD }}>•</Text>
                                    <Text style={[s.body, { flex: 1 }]}>{o}</Text>
                                </View>
                            ))}
                        </View>
                    )}

                    {resumable && tab !== 'seminar' ? (
                        <TouchableOpacity onPress={pickUp} hitSlop={8} style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={s.link}>Pick up the seminar where you left off · {placePercent(place!)}% read</Text>
                            <Ionicons name="arrow-forward" size={14} color={GOLD} />
                        </TouchableOpacity>
                    ) : null}

                    <View style={tabs.bar}>
                        {(['reading', 'seminar'] as Tab[]).map(t => (
                            <TouchableOpacity
                                key={t}
                                style={[tabs.tab, tab === t && tabs.active]}
                                onPress={() => setTab(t)}
                                accessibilityRole="tab"
                                accessibilityState={{ selected: tab === t }}
                            >
                                <Text style={[tabs.text, tab === t && tabs.activeText]}>
                                    {t === 'reading' ? 'Readings' : 'Seminar'}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    {tab === 'reading' ? (
                        data.readings.length === 0 ? (
                            <Text style={[s.meta, { textAlign: 'center' }]}>No readings are assigned to this unit yet.</Text>
                        ) : (
                            <>
                                <Text style={[s.meta, { marginBottom: 10 }]}>
                                    {data.readings.filter(r => checkoffs.done.has(seminarReadingKey(r))).length} of {data.readings.length} read
                                </Text>
                                {data.readings.map(r => (
                                    <Reading
                                        key={r.id}
                                        reading={r}
                                        read={checkoffs.done.has(seminarReadingKey(r))}
                                        onToggleRead={() => checkoffs.toggle(seminarReadingKey(r))}
                                        canTick={checkoffs.ready}
                                    />
                                ))}
                            </>
                        )
                    ) : !data.transcript ? (
                        <Text style={[s.meta, { textAlign: 'center' }]}>The seminar for this unit is being prepared.</Text>
                    ) : (
                        <View onLayout={(e: LayoutChangeEvent) => { transcriptY.current = e.nativeEvent.layout.y; }}>
                            <Text style={s.meta}>
                                {data.transcript.wordCount.toLocaleString()} words · about {data.transcript.minutes} minutes
                                {place && placePercent(place) > 0 ? ` · ${placePercent(place) >= 100 ? 'read to the end' : `${placePercent(place)}% read`}` : ''}
                            </Text>
                            {resumable ? (
                                <TouchableOpacity onPress={pickUp} hitSlop={8} style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Text style={s.link}>Pick up where you left off</Text>
                                    <Ionicons name="arrow-down" size={14} color={GOLD} />
                                </TouchableOpacity>
                            ) : null}
                            {data.transcript.turns.map((t, i) => {
                                const newSegment = t.segment !== data.transcript!.turns[i - 1]?.segment;
                                return (
                                    <Fragment key={t.n}>
                                        {newSegment ? <Text style={[s.sectionTitle, { marginTop: 18 }]}>{t.segment}</Text> : null}
                                        <View
                                            style={{ marginTop: 10, gap: 4 }}
                                            onLayout={(e: LayoutChangeEvent) => {
                                                const { y, height } = e.nativeEvent.layout;
                                                turnBoxes.current.set(t.n, { y, h: height });
                                            }}
                                        >
                                            <Text style={{ color: t.tutor ? GOLD : WARM, fontSize: 13, fontWeight: '700' }}>{t.speaker}</Text>
                                            <Text style={[s.body, { color: BODY }]}>
                                                {t.text}
                                                {t.cites.map(c => (
                                                    <Text key={c} style={{ color: GOLD, fontSize: 11 }}> [{sources.indexOf(c) + 1}]</Text>
                                                ))}
                                            </Text>
                                            {(repliesByTurn.get(t.n) ?? []).length > 0 ? (
                                                <View style={reply.thread}>
                                                    {(repliesByTurn.get(t.n) ?? []).map(r => (
                                                        <ReplyExchange
                                                            key={r.id}
                                                            reply={r}
                                                            tutorName={tutorName}
                                                            waiting={replies.waiting.has(r.id)}
                                                            error={replies.errors[r.id]}
                                                            onRetry={() => replies.retry(r.id)}
                                                            onRemove={() => replies.remove(r.id)}
                                                        />
                                                    ))}
                                                </View>
                                            ) : null}
                                            {composing?.turn === t.n ? (
                                                <ReplyComposer
                                                    key={`${composing.text}|${composing.error ?? ''}`}
                                                    to={t.speaker}
                                                    initialText={composing.text}
                                                    initialError={composing.error}
                                                    onCancel={() => setComposing(null)}
                                                    onSend={body => {
                                                        // The box closes at once; the reply shows under the line while the Tutor answers.
                                                        setComposing(null);
                                                        replies.send(t.n, body).then(err => {
                                                            if (err) setComposing({ turn: t.n, text: body, error: err });
                                                        });
                                                    }}
                                                />
                                            ) : (
                                                <TouchableOpacity
                                                    onPress={() => setComposing({ turn: t.n, text: '', error: null })}
                                                    hitSlop={8}
                                                    style={{ alignSelf: 'flex-start', paddingVertical: 2 }}
                                                    accessibilityLabel={`Reply to ${t.speaker}`}
                                                >
                                                    <Text style={reply.action}>
                                                        {(repliesByTurn.get(t.n) ?? []).length ? 'Reply again' : 'Reply'}
                                                    </Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    </Fragment>
                                );
                            })}
                            {sources.length > 0 && (
                                <View style={[s.card, { marginTop: 20 }]}>
                                    <Text style={s.kicker}>Sources</Text>
                                    {sources.map((c, i) => (
                                        <Text key={c} style={s.meta}>{i + 1}. {c}</Text>
                                    ))}
                                </View>
                            )}
                        </View>
                    )}

                    <View style={{ marginTop: 24, gap: 10 }}>
                        {data.quiz.count > 0 ? (
                            <TouchableOpacity style={s.primaryButton} onPress={() => router.push(`/courses/${courseId}/quiz/${n}` as any)}>
                                <Text style={s.primaryButtonText}>
                                    {result?.status === 'passed' ? 'Review the quiz' : 'Take the quiz'}
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity style={s.secondaryButton} onPress={() => router.push(`/courses/${courseId}/proctor/${n}` as any)}>
                            <Text style={s.secondaryButtonText}>Discuss with the Proctor</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={[s.row, { marginTop: 24 }]}>
                        {prev ? (
                            <TouchableOpacity onPress={() => go(prev.number)} hitSlop={8}>
                                <Text style={s.link}>Unit {toRoman(prev.number)}</Text>
                            </TouchableOpacity>
                        ) : <View />}
                        {next ? (
                            <TouchableOpacity onPress={() => go(next.number)} disabled={nextLocked} hitSlop={8}>
                                <Text style={[s.link, nextLocked && { color: MUTED }]}>
                                    {nextLocked ? 'Pass the quiz to open the next unit' : `Unit ${toRoman(next.number)}`}
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </ScrollView>
                </KeyboardAvoidingView>
            )}
        </SafeAreaView>
    );
}

// A member's reply under a line, and the Tutor's answer, as a third voice.
function ReplyExchange({ reply: r, tutorName, waiting, error, onRetry, onRemove }: {
    reply: SeminarDialogueReply; tutorName: string; waiting: boolean; error?: string; onRetry: () => void; onRemove: () => void;
}) {
    const pending = r.id.startsWith('pending-');
    return (
        <View style={{ gap: 6 }}>
            <View style={{ gap: 2 }}>
                <Text style={{ color: YOU, fontSize: 13, fontWeight: '700' }}>You</Text>
                <Text style={[s.body, { color: BODY }]}>{r.body}</Text>
            </View>
            {r.tutorReply ? (
                <View style={{ gap: 2 }}>
                    <Text style={{ color: GOLD, fontSize: 13, fontWeight: '700' }}>{tutorName}</Text>
                    <Text style={[s.body, { color: BODY }]}>{r.tutorReply}</Text>
                </View>
            ) : waiting ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color={GOLD} />
                    <Text style={[s.meta, { fontStyle: 'italic' }]}>{tutorName} is thinking about your reply...</Text>
                </View>
            ) : (
                <View style={{ gap: 4 }}>
                    <Text style={[s.meta, { color: '#d9776b' }]}>{error ?? `${tutorName} has not answered yet.`}</Text>
                    <TouchableOpacity onPress={onRetry} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
                        <Text style={s.link}>Ask again</Text>
                    </TouchableOpacity>
                </View>
            )}
            {!pending && !waiting ? (
                <TouchableOpacity onPress={onRemove} hitSlop={8} style={{ alignSelf: 'flex-start' }} accessibilityLabel="Remove this reply">
                    <Text style={[reply.action, { color: '#666' }]}>Remove</Text>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

function ReplyComposer({ to, initialText, initialError, onSend, onCancel }: {
    to: string; initialText: string; initialError: string | null; onSend: (body: string) => void; onCancel: () => void;
}) {
    const [text, setText] = useState(initialText);
    const empty = !text.trim();
    return (
        <View style={{ gap: 8, marginTop: 6 }}>
            <TextInput
                autoFocus
                value={text}
                onChangeText={(t: string) => setText(t)}
                placeholder={`Your reply to ${to}`}
                placeholderTextColor={MUTED}
                multiline
                maxLength={SEMINAR_REPLY_MAX}
                style={{
                    minHeight: 80, maxHeight: 180, backgroundColor: CARD, color: BODY,
                    borderRadius: 12, borderWidth: 1, borderColor: '#c9a84c33',
                    paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontSize: 16, textAlignVertical: 'top',
                }}
            />
            {initialError ? <Text style={[s.meta, { color: '#d9776b' }]}>{initialError}</Text> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
                <TouchableOpacity
                    onPress={() => { if (!empty) onSend(text.trim()); }}
                    disabled={empty}
                    accessibilityRole="button"
                    style={{ backgroundColor: empty ? '#c9a84c33' : GOLD, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 9 }}
                >
                    <Text style={{ color: empty ? MUTED : '#1a1a2e', fontWeight: '700', fontSize: 14 }}>Send</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onCancel} hitSlop={8}>
                    <Text style={{ color: MUTED, fontSize: 14 }}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const reply = {
    thread: { marginTop: 8, marginLeft: 10, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: '#c9a84c66', gap: 12 },
    action: { color: MUTED, fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const },
};

// A printed reading opens on its first paragraphs and the rest waits for
// "Keep reading": printed whole, a unit's Seneca readings ran to thousands of
// words, an endless scroll on a phone. The web classroom does the same
// (academy/web/src/components/seminar-track/SeminarTrackCourse.tsx).
const OPENING_WORDS = 140;
const countWords = (t: string) => t.match(/\S+/g)?.length ?? 0;
const paragraphs = (t: string) => t.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);

function readingOpening(passages: AcademySeminarReading['passages']): { text: string; more: boolean } {
    if (!passages.length) return { text: '', more: false };
    const paras = paragraphs(passages[0].text);
    const out: string[] = [];
    let used = 0;
    for (const p of paras) {
        const n = countWords(p);
        if (out.length && used + n > OPENING_WORDS) break;
        out.push(p);
        used += n;
    }
    let cut = false;
    if (used > OPENING_WORDS * 2) {
        const sentences = out[0].split(/(?<=[.!?]["'\u201d\u2019]?)\s+/);
        let kept = '';
        let n = 0;
        for (const sen of sentences) {
            kept = kept ? `${kept} ${sen}` : sen;
            n += countWords(sen);
            if (n >= OPENING_WORDS) break;
        }
        cut = kept.length < out[0].length;
        out[0] = kept;
    }
    return { text: out.join('\n\n'), more: cut || out.length < paras.length || passages.length > 1 };
}

function Reading({ reading: r, read, onToggleRead, canTick }: { reading: AcademySeminarReading; read: boolean; onToggleRead: () => void; canTick: boolean }) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const full = r.access === 'full';
    const minutes = useMemo(() => Math.max(1, Math.round(r.passages.reduce((n, p) => n + countWords(p.text), 0) / 220)), [r.passages]);
    const opening = useMemo(() => readingOpening(r.passages), [r.passages]);
    const libraryLink = (id: string) => (
        <TouchableOpacity
            onPress={() => router.push(libraryReaderRoute({ chunk: id }) as any)}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}
        >
            <Text style={s.link}>Read in the Library</Text>
            <Ionicons name="book-outline" size={14} color={GOLD} />
        </TouchableOpacity>
    );
    return (
        <View style={[s.card, { marginBottom: 14 }]}>
            <Text style={s.kicker}>{r.role}</Text>
            <Text style={s.cardTitle}>{r.author}, {r.work}</Text>
            {r.locator || (full && r.passages.length > 0) ? (
                <Text style={s.meta}>
                    {[r.locator, full && r.passages.length > 0 ? `about ${minutes} min` : ''].filter(Boolean).join(' · ')}
                </Text>
            ) : null}
            {r.guide ? <Prose text={r.guide} style={{ color: '#bbb', fontStyle: 'italic' }} /> : null}
            {r.access === 'own' ? (
                <Text style={[s.body, { color: WARM }]}>
                    Read this in your own copy{r.locator ? `: ${r.locator}` : ''}.
                </Text>
            ) : null}
            {r.access === 'own' && r.bookUrl ? (
                <TouchableOpacity
                    onPress={() => WebBrowser.openBrowserAsync(r.bookUrl!).catch(() => {})}
                    hitSlop={8}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 4 }}
                >
                    <Text style={s.link}>The book at the publisher</Text>
                    <Ionicons name="open-outline" size={14} color={GOLD} />
                </TouchableOpacity>
            ) : null}
            {r.passages.length > 0 && full && !open ? (
                <View style={{ gap: 8, marginTop: 6 }}>
                    <Prose text={opening.text} style={{ fontSize: 16, lineHeight: 25 }} />
                    {opening.more ? (
                        <TouchableOpacity onPress={() => setOpen(true)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={s.link}>Keep reading · about {minutes} min</Text>
                            <Ionicons name="chevron-down" size={14} color={GOLD} />
                        </TouchableOpacity>
                    ) : null}
                    {libraryLink(r.passages[0].id)}
                </View>
            ) : null}
            {r.passages.length > 0 && !full ? (
                <TouchableOpacity onPress={() => setOpen(o => !o)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={s.link}>{open ? 'Hide the summary' : 'Show the Academy summary'}</Text>
                    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={GOLD} />
                </TouchableOpacity>
            ) : null}
            {r.passages.length > 0 && open ? (
                <>
                    {r.passages.map(p => (
                        <View key={p.id} style={{ gap: 4, marginTop: 6 }}>
                            {p.label ? <Text style={[s.meta, { color: GOLD }]}>{p.label}</Text> : null}
                            <Prose text={p.text} style={{ fontSize: 16, lineHeight: 25 }} />
                            {full ? libraryLink(p.id) : null}
                        </View>
                    ))}
                    {full ? (
                        <TouchableOpacity onPress={() => setOpen(false)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                            <Text style={s.link}>Show less</Text>
                            <Ionicons name="chevron-up" size={14} color={GOLD} />
                        </TouchableOpacity>
                    ) : null}
                </>
            ) : null}
            <View style={{ marginTop: 10 }}>
                <ReadCheck
                    checked={read}
                    onToggle={onToggleRead}
                    disabled={!canTick}
                    label={`${r.author}, ${r.work}${r.locator ? `, ${r.locator}` : ''}`}
                />
            </View>
        </View>
    );
}

const tabs = {
    bar: { flexDirection: 'row' as const, gap: 8, marginTop: 20, marginBottom: 16 },
    tab: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: '#2a3355', alignItems: 'center' as const, backgroundColor: CARD },
    active: { borderColor: GOLD },
    text: { color: MUTED, fontSize: 14, fontWeight: '600' as const },
    activeText: { color: GOLD },
};
