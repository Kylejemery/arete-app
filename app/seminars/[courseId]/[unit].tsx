import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Fragment, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { paywallRoute } from '@/lib/paywall';
import {
    AcademyError, getAcademySeminar, getAcademySeminarUnit, getCourseProgress, libraryReaderRoute, seminarUnitLocked, toRoman,
    type AcademySeminar, type AcademySeminarReading, type AcademySeminarUnit, type SessionStanding,
} from '@/lib/academyNative';
import { BODY, CARD, GOLD, MUTED, Prose, ReadCheck, WARM, academy as s } from '@/components/academy/AcademyUI';
import { seminarReadingKey, useReadingCheckoffs } from '@/hooks/useReadingCheckoffs';
import { goBack } from '@/lib/navigation';

type Tab = 'reading' | 'seminar';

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
                <ScrollView contentContainerStyle={s.scroll}>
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
                        <View>
                            <Text style={s.meta}>
                                {data.transcript.wordCount.toLocaleString()} words · about {data.transcript.minutes} minutes
                            </Text>
                            {data.transcript.turns.map((t, i) => {
                                const newSegment = t.segment !== data.transcript!.turns[i - 1]?.segment;
                                return (
                                    <Fragment key={t.n}>
                                        {newSegment ? <Text style={[s.sectionTitle, { marginTop: 18 }]}>{t.segment}</Text> : null}
                                        <View style={{ marginTop: 10, gap: 4 }}>
                                            <Text style={{ color: t.tutor ? GOLD : WARM, fontSize: 13, fontWeight: '700' }}>{t.speaker}</Text>
                                            <Text style={[s.body, { color: BODY }]}>
                                                {t.text}
                                                {t.cites.map(c => (
                                                    <Text key={c} style={{ color: GOLD, fontSize: 11 }}> [{sources.indexOf(c) + 1}]</Text>
                                                ))}
                                            </Text>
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
            )}
        </SafeAreaView>
    );
}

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
