import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { paywallRoute } from '@/lib/paywall';
import {
    AcademyError, getAcademyCatalog, getAcademyLesson, getCourseProgress, hasCompletedFast, libraryReaderRoute, lockReasonFor,
    NATIVE_PROCTOR_COURSES, saveLastLesson, type AcademyCourse, type AcademyLesson, type AcademyReadingLink, type AcademyTable, type LockReason,
} from '@/lib/academyNative';
import { GOLD, MUTED, Prose, ReadCheck, WARM, academy as s } from '@/components/academy/AcademyUI';
import { readingKey, useReadingCheckoffs } from '@/hooks/useReadingCheckoffs';
import { goBack } from '@/lib/navigation';

/**
 * The lesson reader: one session's text, read natively from the Academy's
 * app API. The quiz and the Proctor open natively; the Proctor for PHIL 705
 * and the language courses stays on the web course page, so that button opens
 * the page in the in-app Academy at this session.
 */
export default function LessonScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ courseId: string; sessionId: string }>();
    const courseId = params.courseId;
    const sessionId = Number(params.sessionId);

    const [lesson, setLesson] = useState<AcademyLesson | null>(null);
    const [course, setCourse] = useState<AcademyCourse | null>(null);
    const [lock, setLock] = useState<LockReason>(null);
    const [nextLock, setNextLock] = useState<LockReason>(null);
    const [passed, setPassed] = useState<{ score: number | null } | null>(null);
    const [error, setError] = useState<{ message: string; upgrade: boolean } | null>(null);
    const [shown, setShown] = useState<Record<number, boolean>>({});
    const checkoffs = useReadingCheckoffs(courseId, sessionId);

    const load = useCallback(async () => {
        try {
            const catalog = await getAcademyCatalog();
            const c = catalog.courses.find(x => x.id === courseId) ?? null;
            if (!c) { setError({ message: 'This course is not in the Academy.', upgrade: false }); return; }
            setCourse(c);
            if (!c.canOpen) { setError({ message: 'This course is part of Arete Premium.', upgrade: true }); return; }

            const [progress, fast] = await Promise.all([
                getCourseProgress(c.id),
                c.id === 'phil-707' ? hasCompletedFast() : Promise.resolve(false),
            ]);
            const opts = { isAdmin: catalog.standing.isAdmin, fastCompleted: fast };
            const here = lockReasonFor(c, sessionId, progress, opts);
            const idx = c.sessions.findIndex(x => x.id === sessionId);
            const next = c.sessions[idx + 1];
            setLock(here);
            setNextLock(next ? lockReasonFor(c, next.id, progress, opts) : null);
            const mine = progress[sessionId];
            setPassed(mine?.status === 'passed' ? { score: mine.score } : null);
            if (here) return;

            const l = await getAcademyLesson(c.id, sessionId);
            setLesson(l);
            setError(null);
            saveLastLesson({ courseId: c.id, courseCode: c.code, sessionId, title: l.title });
        } catch (e) {
            if (e instanceof AcademyError) setError({ message: e.message, upgrade: e.upgrade });
            else setError({ message: 'The Academy could not be reached.', upgrade: false });
        }
    }, [courseId, sessionId]);

    useEffect(() => { setLesson(null); setError(null); setShown({}); }, [courseId, sessionId]);
    // Re-read on return: a passed quiz opens the next session.
    useFocusEffect(useCallback(() => { load(); }, [load]));

    const idx = course ? course.sessions.findIndex(x => x.id === sessionId) : -1;
    const prev = course && idx > 0 ? course.sessions[idx - 1] : null;
    const next = course && idx >= 0 ? course.sessions[idx + 1] ?? null : null;

    const openOnWeb = () => {
        const path = lesson?.webPath ?? `/dashboard/courses/${courseId}?session=${sessionId}`;
        router.push({ pathname: '/academy', params: { path } } as any);
    };
    const goTo = (id: number) => router.replace(`/courses/${courseId}/${id}` as any);

    return (
        <SafeAreaView style={s.screen}>
            <View style={s.header}>
                <TouchableOpacity onPress={() => goBack('/courses')} style={s.headerButton} hitSlop={8}>
                    <Ionicons name="chevron-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={s.headerTitle} numberOfLines={1}>
                    {course ? `${course.code} · Session ${sessionId}` : `Session ${sessionId}`}
                </Text>
                <TouchableOpacity onPress={openOnWeb} style={s.headerButton} hitSlop={8} accessibilityLabel="Open this session on the Academy site">
                    <Ionicons name="globe-outline" size={20} color={GOLD} />
                </TouchableOpacity>
            </View>

            {error ? (
                <View style={s.center}>
                    <Text style={[s.noticeText, { textAlign: 'center' }]}>{error.message}</Text>
                    {error.upgrade ? (
                        <TouchableOpacity style={[s.primaryButton, { alignSelf: 'stretch' }]} onPress={() => router.push(paywallRoute('academy_upgrade'))}>
                            <Text style={s.primaryButtonText}>See Arete Premium</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity onPress={load} hitSlop={8}><Text style={s.link}>Try again</Text></TouchableOpacity>
                    )}
                </View>
            ) : lock ? (
                <View style={s.center}>
                    <Ionicons name="lock-closed-outline" size={28} color={MUTED} />
                    <Text style={[s.noticeText, { textAlign: 'center' }]}>
                        {lock === 'fast'
                            ? 'This session opens once your fast is logged and reviewed.'
                            : 'This session opens when you pass the quiz for the session before it.'}
                    </Text>
                    {prev && (
                        <TouchableOpacity style={[s.secondaryButton, { alignSelf: 'stretch' }]} onPress={() => goTo(prev.id)}>
                            <Text style={s.secondaryButtonText}>Go to session {prev.id}</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ) : !lesson ? (
                <View style={s.center}>
                    <ActivityIndicator size="large" color={GOLD} />
                    <Text style={s.waiting}>Opening the lesson…</Text>
                </View>
            ) : (
                <ScrollView contentContainerStyle={s.scroll}>
                    {lesson.block ? <Text style={s.kicker}>{lesson.block}</Text> : null}
                    <Text style={[s.cardTitle, { fontSize: 25, lineHeight: 32, marginTop: 6 }]}>{lesson.title}</Text>
                    {lesson.subtitle ? <Text style={[s.body, { color: WARM, fontStyle: 'italic', marginTop: 6 }]}>{lesson.subtitle}</Text> : null}
                    {passed && (
                        <View style={[s.badge, { alignSelf: 'flex-start', marginTop: 12 }]}>
                            <Ionicons name="checkmark" size={11} color={GOLD} />
                            <Text style={s.badgeText}>
                                Passed{typeof passed.score === 'number' ? ` · ${Math.round(passed.score)}%` : ''}
                            </Text>
                        </View>
                    )}

                    {lesson.preparing && (
                        <View style={[s.notice, { marginTop: 18 }]}>
                            <Text style={s.noticeText}>This session is still being prepared. Its outline is below.</Text>
                        </View>
                    )}

                    {lesson.quote && (
                        <View style={{ marginTop: 22, borderLeftWidth: 2, borderLeftColor: '#c9a84c55', paddingLeft: 14 }}>
                            <Prose text={lesson.quote.text} style={{ fontStyle: 'italic', color: WARM }} />
                            <Text style={[s.meta, { marginTop: 6 }]}>{lesson.quote.source}</Text>
                        </View>
                    )}

                    {lesson.videoUrl && (
                        <TouchableOpacity
                            style={[s.secondaryButton, { marginTop: 20, flexDirection: 'row', justifyContent: 'center', gap: 8 }]}
                            onPress={() => WebBrowser.openBrowserAsync(lesson.videoUrl!)}
                        >
                            <Ionicons name="play-circle-outline" size={18} color={GOLD} />
                            <Text style={s.secondaryButtonText}>Watch the lecture</Text>
                        </TouchableOpacity>
                    )}

                    {lesson.briefing && (
                        <Section title="Briefing">
                            {lesson.briefing.problem ? <Labeled label="The problem" text={lesson.briefing.problem} /> : null}
                            {lesson.briefing.whyItMatters ? <Labeled label="Why it matters" text={lesson.briefing.whyItMatters} /> : null}
                            {lesson.briefing.watchFor.length > 0 && (
                                <View style={{ gap: 6 }}>
                                    <Text style={s.kicker}>Watch for</Text>
                                    {lesson.briefing.watchFor.map((w, i) => <Bullet key={i} text={w} />)}
                                </View>
                            )}
                            {lesson.briefing.yourTask ? <Labeled label="Your task" text={lesson.briefing.yourTask} /> : null}
                        </Section>
                    )}

                    {lesson.objectives.length > 0 && (
                        <Section title="By the end of this session">
                            {lesson.objectives.map((o, i) => <Bullet key={i} text={o} />)}
                        </Section>
                    )}

                    {lesson.targetText && (
                        <Section title="The text">
                            <Prose text={lesson.targetText} style={{ color: WARM }} />
                        </Section>
                    )}

                    {lesson.parts.map((part, i) => (
                        <Section key={i} title={part.heading}>
                            {part.paragraphs.map((p, j) => <Prose key={j} text={p} />)}
                            {part.tables.map((t, j) => <Table key={`t${j}`} table={t} />)}
                            {part.callout && (
                                <View style={[s.notice, { marginTop: 4, marginBottom: 0 }]}>
                                    {part.callout.label ? <Text style={s.kicker}>{part.callout.label}</Text> : null}
                                    <Prose text={part.callout.text} style={s.noticeText} />
                                </View>
                            )}
                        </Section>
                    ))}

                    {lesson.vocabulary.length > 0 && (
                        <Section title="Vocabulary">
                            {lesson.vocabulary.map((v, i) => (
                                <View key={i} style={[s.row, { alignItems: 'flex-start', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#2a2a3e' }]}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={{ color: GOLD, fontSize: 17 }}>{v.term}</Text>
                                        {v.pronunciation ? <Text style={s.meta}>{v.pronunciation}</Text> : null}
                                    </View>
                                    <Text style={[s.body, { flex: 1, textAlign: 'right', fontSize: 15 }]}>{v.english}</Text>
                                </View>
                            ))}
                        </Section>
                    )}

                    {lesson.exercises.length > 0 && (
                        <Section title="Practice">
                            {lesson.exercises.map((x, i) => (
                                <View key={i} style={[s.card, { marginBottom: 0 }]}>
                                    <Text style={s.kicker}>{x.label}</Text>
                                    <Prose text={x.prompt} />
                                    {x.answer && (shown[i] ? (
                                        <Prose text={x.answer} style={{ color: WARM, fontStyle: 'italic' }} />
                                    ) : (
                                        <TouchableOpacity onPress={() => setShown(m => ({ ...m, [i]: true }))} hitSlop={8}>
                                            <Text style={s.link}>Show answer</Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            ))}
                        </Section>
                    )}

                    {lesson.readings.length > 0 && (
                        <Section title="Readings">
                            <Text style={s.meta}>
                                {lesson.readings.filter(r => checkoffs.done.has(readingKey(r.source, r.passage))).length} of {lesson.readings.length} read
                            </Text>
                            {lesson.readings.map((r, i) => {
                                const key = readingKey(r.source, r.passage);
                                return (
                                    <View key={i} style={{ gap: 4 }}>
                                        <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{r.source}</Text>
                                        {r.passage ? <Text style={s.meta}>{r.passage}</Text> : null}
                                        {r.note ? <Prose text={r.note} style={{ fontSize: 15 }} /> : null}
                                        {r.link ? <ReadingLinkButton link={r.link} /> : null}
                                        <ReadCheck
                                            checked={checkoffs.done.has(key)}
                                            onToggle={() => checkoffs.toggle(key)}
                                            disabled={!checkoffs.ready}
                                            label={[r.source, r.passage].filter(Boolean).join(', ')}
                                        />
                                    </View>
                                );
                            })}
                        </Section>
                    )}

                    {lesson.prompt && (
                        <Section title="To think about">
                            <Prose text={lesson.prompt} />
                        </Section>
                    )}

                    {lesson.practice && (
                        <Section title="This week's practice">
                            <Prose text={lesson.practice.coreIdea} style={{ color: WARM }} />
                            <Prose text={lesson.practice.assignment} />
                            <Text style={s.meta}>{lesson.practice.duration}</Text>
                        </Section>
                    )}

                    <View style={{ marginTop: 28, gap: 10 }}>
                        {lesson.quiz.count > 0 && (
                            <TouchableOpacity style={s.primaryButton} onPress={() => router.push(`/courses/${courseId}/quiz/${sessionId}` as any)}>
                                <Text style={s.primaryButtonText}>{passed ? 'Review the quiz' : 'Take the quiz'}</Text>
                            </TouchableOpacity>
                        )}
                        {NATIVE_PROCTOR_COURSES.has(lesson.courseId) ? (
                            <TouchableOpacity style={s.secondaryButton} onPress={() => router.push(`/courses/${courseId}/proctor/${sessionId}` as any)}>
                                <Text style={s.secondaryButtonText}>Discuss with the Proctor</Text>
                            </TouchableOpacity>
                        ) : (
                            <>
                                <TouchableOpacity style={s.secondaryButton} onPress={openOnWeb}>
                                    <Text style={s.secondaryButtonText}>Discuss with the Proctor</Text>
                                </TouchableOpacity>
                                <Text style={[s.meta, { textAlign: 'center' }]}>The Proctor for this course opens on the Academy page.</Text>
                            </>
                        )}
                    </View>

                    <View style={[s.row, { marginTop: 28 }]}>
                        {prev ? (
                            <TouchableOpacity onPress={() => goTo(prev.id)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Ionicons name="chevron-back" size={16} color={GOLD} />
                                <Text style={s.link}>Session {prev.id}</Text>
                            </TouchableOpacity>
                        ) : <View />}
                        {next ? (
                            nextLock ? (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                    <Ionicons name="lock-closed-outline" size={14} color={MUTED} />
                                    <Text style={s.meta}>Session {next.id}</Text>
                                </View>
                            ) : (
                                <TouchableOpacity onPress={() => goTo(next.id)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                    <Text style={s.link}>Session {next.id}</Text>
                                    <Ionicons name="chevron-forward" size={16} color={GOLD} />
                                </TouchableOpacity>
                            )
                        ) : <View />}
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

// An assigned reading's way in: a corpus text opens in the Library reader at
// the passage, scholarship opens its publisher or DOI page in the browser.
function ReadingLinkButton({ link }: { link: AcademyReadingLink }) {
    const router = useRouter();
    const library = link.kind === 'library';
    const open = () => {
        if (link.kind === 'library') router.push(libraryReaderRoute(link) as any);
        else WebBrowser.openBrowserAsync(link.url).catch(() => {});
    };
    return (
        <TouchableOpacity onPress={open} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
            <Text style={s.link}>{library ? 'Read in the Library' : 'Publisher page'}</Text>
            <Ionicons name={library ? 'book-outline' : 'open-outline'} size={14} color={GOLD} />
        </TouchableOpacity>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <View style={{ marginTop: 28, gap: 12 }}>
            <Text style={s.sectionTitle}>{title}</Text>
            {children}
        </View>
    );
}

function Labeled({ label, text }: { label: string; text: string }) {
    return (
        <View style={{ gap: 4 }}>
            <Text style={s.kicker}>{label}</Text>
            <Prose text={text} />
        </View>
    );
}

function Bullet({ text }: { text: string }) {
    return (
        <View style={{ flexDirection: 'row', gap: 10 }}>
            <Text style={{ color: GOLD, fontSize: 16, lineHeight: 25 }}>•</Text>
            <View style={{ flex: 1 }}><Prose text={text} /></View>
        </View>
    );
}

function Table({ table }: { table: AcademyTable }) {
    return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ borderWidth: 1, borderColor: '#c9a84c33', borderRadius: 8, overflow: 'hidden' }}>
                {table.title ? <Text style={[s.kicker, { padding: 10 }]}>{table.title}</Text> : null}
                {[table.headers, ...table.rows].map((row, r) => (
                    <View key={r} style={{ flexDirection: 'row', backgroundColor: r === 0 ? '#c9a84c14' : 'transparent', borderTopWidth: r === 0 ? 0 : 1, borderTopColor: '#2a2a3e' }}>
                        {row.map((cell, c) => (
                            <View key={c} style={{ width: 140, padding: 10 }}>
                                <Prose text={cell} style={{ fontSize: 14, lineHeight: 20, fontWeight: r === 0 ? '700' : '400' }} />
                            </View>
                        ))}
                    </View>
                ))}
            </View>
        </ScrollView>
    );
}
