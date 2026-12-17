import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, Text, TextInput,
    TouchableOpacity, View,
} from 'react-native';
import { paywallRoute } from '@/lib/paywall';
import {
    AcademyError, getAcademyCatalog, getAcademyQuiz, loadQuizDraft, retakeAcademyQuiz, saveQuizDraft,
    submitAcademyQuiz, type AcademyQuiz, type AcademyQuizGrade, type AcademyQuizReveal, type QuizAnswer,
    type QuizVerdict,
    isSeminarCourse, getAcademySeminar,
} from '@/lib/academyNative';
import { BODY, CARD, GOLD, MUTED, Prose, WARM, academy as s } from '@/components/academy/AcademyUI';
import { goBack } from '@/lib/navigation';

const GREEN = '#5fbf7f';
const RED = '#d9776b';
const MIN_WRITTEN = 10;

const VERDICT_LABEL: Record<QuizVerdict, string> = { correct: 'Correct', partial: 'Partial credit', incorrect: 'Incorrect' };
const VERDICT_COLOR: Record<QuizVerdict, string> = { correct: GREEN, partial: GOLD, incorrect: RED };

const emptyFor = (type: 'open' | 'mc' | 'msq'): QuizAnswer => (type === 'open' ? '' : type === 'mc' ? null : []);

function isAnswered(type: 'open' | 'mc' | 'msq', a: QuizAnswer): boolean {
    if (type === 'open') return typeof a === 'string' && a.trim().length >= MIN_WRITTEN;
    if (type === 'mc') return typeof a === 'number';
    return Array.isArray(a) && a.length > 0;
}

interface Graded {
    status: string;
    score: number;
    grading: AcademyQuizGrade[];
    reveal: AcademyQuizReveal[];
    /** A failed attempt in a course that keeps its answers until the quiz is passed. */
    held: boolean;
}

// The site's own words for a held answer (academy/web/src/lib/quiz-hold.ts).
const HELD_ANSWER_LINE = 'The reference answer opens once you pass the quiz.';

/**
 * The session quiz, native. The Academy site grades it: choice questions on
 * the spot, written answers by the Proctor, with the same pass mark and
 * retake rules as the web quiz. A passed quiz opens the next session.
 */
export default function QuizScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ courseId: string; sessionId: string }>();
    const courseId = params.courseId;
    const sessionId = Number(params.sessionId);

    const [data, setData] = useState<AcademyQuiz | null>(null);
    const [courseCode, setCourseCode] = useState<string | null>(null);
    const [nextSession, setNextSession] = useState<number | null>(null);
    const [answers, setAnswers] = useState<QuizAnswer[]>([]);
    const [graded, setGraded] = useState<Graded | null>(null);
    const [best, setBest] = useState<{ status: string; score: number } | null>(null);
    const [error, setError] = useState<{ message: string; upgrade: boolean } | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [busy, setBusy] = useState<'submit' | 'retake' | null>(null);
    const scroll = useRef<ScrollView>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            let q: AcademyQuiz;
            if (isSeminarCourse(courseId)) {
                // A seminar's units come from the seminar itself, not the catalog.
                const [quiz, sem] = await Promise.all([getAcademyQuiz(courseId, sessionId), getAcademySeminar(courseId)]);
                q = quiz;
                setCourseCode(sem.course.code);
                const idx = sem.units.findIndex(u => u.number === sessionId);
                setNextSession(idx >= 0 ? sem.units[idx + 1]?.number ?? null : null);
            } else {
                const [quiz, catalog] = await Promise.all([getAcademyQuiz(courseId, sessionId), getAcademyCatalog()]);
                q = quiz;
                const course = catalog.courses.find(c => c.id === courseId);
                setCourseCode(course?.code ?? null);
                const idx = course ? course.sessions.findIndex(x => x.id === sessionId) : -1;
                setNextSession(course && idx >= 0 ? course.sessions[idx + 1]?.id ?? null : null);
            }
            setData(q);
            const blank = q.quiz.questions.map(x => emptyFor(x.type));
            if (q.saved?.answers && q.saved.grading && q.reveal && typeof q.saved.score === 'number') {
                // A graded Proctor attempt stands until the student retakes it.
                setAnswers(q.saved.answers);
                setGraded({ status: q.saved.status, score: q.saved.score, grading: q.saved.grading, reveal: q.reveal, held: q.held === true });
            } else {
                setAnswers((await loadQuizDraft(courseId, sessionId, blank.length)) ?? blank);
                setGraded(null);
            }
            setBest(q.quiz.style === 'drill' && q.saved && typeof q.saved.score === 'number'
                ? { status: q.saved.status, score: q.saved.score }
                : null);
        } catch (e) {
            if (e instanceof AcademyError) setError({ message: e.message, upgrade: e.upgrade });
            else setError({ message: 'The Academy could not be reached.', upgrade: false });
        }
    }, [courseId, sessionId]);

    useEffect(() => { load(); }, [load]);

    const setAnswer = (i: number, value: QuizAnswer) => {
        setAnswers(prev => {
            const next = [...prev];
            next[i] = value;
            saveQuizDraft(courseId, sessionId, next);
            return next;
        });
    };

    const toggle = (i: number, option: number) => {
        const cur = Array.isArray(answers[i]) ? (answers[i] as number[]) : [];
        setAnswer(i, cur.includes(option) ? cur.filter(o => o !== option) : [...cur, option]);
    };

    const questions = data?.quiz.questions ?? [];
    const remaining = questions.filter((q, i) => !isAnswered(q.type, answers[i])).length;
    const hasWritten = questions.some(q => q.type === 'open');

    const submit = async () => {
        if (!data || remaining > 0 || busy) return;
        setBusy('submit');
        setSubmitError(null);
        try {
            const r = await submitAcademyQuiz(courseId, sessionId, answers);
            setGraded({ status: r.attempt.status, score: r.attempt.score, grading: r.attempt.grading, reveal: r.reveal, held: r.held === true });
            setBest(data.quiz.style === 'drill' ? r.best : null);
            if (data.quiz.style === 'proctor') saveQuizDraft(courseId, sessionId, null);
            scroll.current?.scrollTo({ y: 0, animated: true });
        } catch (e) {
            setSubmitError(e instanceof Error ? e.message : 'The quiz could not be graded. Try again.');
        } finally {
            setBusy(null);
        }
    };

    const retake = async () => {
        if (!data || busy) return;
        if (data.quiz.style === 'drill') {
            // Drill quizzes keep the best score; a new attempt starts clean.
            const blank = questions.map(q => emptyFor(q.type));
            setAnswers(blank);
            saveQuizDraft(courseId, sessionId, null);
            setGraded(null);
            scroll.current?.scrollTo({ y: 0, animated: true });
            return;
        }
        setBusy('retake');
        try {
            await retakeAcademyQuiz(courseId, sessionId);
            setAnswers(questions.map(q => emptyFor(q.type)));
            saveQuizDraft(courseId, sessionId, null);
            setGraded(null);
            scroll.current?.scrollTo({ y: 0, animated: true });
        } catch (e) {
            setSubmitError(e instanceof Error ? e.message : 'The quiz could not be reset. Try again.');
        } finally {
            setBusy(null);
        }
    };

    const gradeOf = (i: number) => graded?.grading.find(g => g.index === i) ?? null;
    const revealOf = (i: number) => graded?.reveal.find(r => r.index === i) ?? null;
    const passed = graded?.status === 'passed';
    const unitWord = isSeminarCourse(courseId) ? 'Unit' : 'Session';
    const style = data?.quiz.style;

    return (
        <SafeAreaView style={s.screen}>
            <View style={s.header}>
                <TouchableOpacity onPress={() => goBack('/courses')} style={s.headerButton} hitSlop={8}>
                    <Ionicons name="chevron-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={s.headerTitle} numberOfLines={1}>
                    {courseCode ? `${courseCode} · ${unitWord} ${sessionId} quiz` : `${unitWord} ${sessionId} quiz`}
                </Text>
                <View style={s.headerButton} />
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
            ) : !data ? (
                <View style={s.center}>
                    <ActivityIndicator size="large" color={GOLD} />
                    <Text style={s.waiting}>Opening the quiz…</Text>
                </View>
            ) : (
                <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    <ScrollView ref={scroll} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
                        {graded ? (
                            <View style={[s.card, { borderColor: passed ? GREEN : RED, marginBottom: 20 }]}>
                                <Text style={[s.kicker, { color: passed ? GREEN : RED }]}>{passed ? 'Passed' : 'Not passed yet'}</Text>
                                <Text style={[s.cardTitle, { fontSize: 28, lineHeight: 34 }]}>{graded.score}%</Text>
                                <Text style={[s.body, { fontSize: 15, lineHeight: 22 }]}>
                                    {passed
                                        ? nextSession ? `You need ${data.quiz.passMark}% to pass, and ${unitWord.toLowerCase()} ${nextSession} is now open.` : `You need ${data.quiz.passMark}% to pass.`
                                        : `You need ${data.quiz.passMark}% to pass. Review the feedback below, then take it again.`}
                                </Text>
                                {graded.held && (
                                    <Text style={[s.body, { fontSize: 15, lineHeight: 22, color: '#bbb' }]}>
                                        The reference answers stay closed until you pass. Use the feedback below to see where to return to the lesson, or work the question through with the Proctor, then take the quiz again.
                                    </Text>
                                )}
                                {best && best.score > graded.score && (
                                    <Text style={s.meta}>Your best score, {best.score}%, still stands.</Text>
                                )}
                                {data.saved?.adminNotes ? <Prose text={data.saved.adminNotes} style={{ fontSize: 15, color: WARM }} /> : null}
                                <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                                    {passed && nextSession ? (
                                        <TouchableOpacity
                                            style={[s.primaryButton, { flex: 1 }]}
                                            onPress={() => router.replace((isSeminarCourse(courseId) ? `/seminars/${courseId}/${nextSession}` : `/courses/${courseId}/${nextSession}`) as any)}
                                        >
                                            <Text style={s.primaryButtonText}>Go to {unitWord.toLowerCase()} {nextSession}</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                    {(!passed || style === 'drill') && (
                                        <TouchableOpacity
                                            style={[passed ? s.secondaryButton : s.primaryButton, { flex: 1 }]}
                                            onPress={retake}
                                            disabled={busy !== null}
                                        >
                                            {busy === 'retake'
                                                ? <ActivityIndicator color={passed ? GOLD : undefined} />
                                                : <Text style={passed ? s.secondaryButtonText : s.primaryButtonText}>Take it again</Text>}
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        ) : (
                            <View style={{ marginBottom: 20, gap: 6 }}>
                                <Text style={s.kicker}>{unitWord} quiz</Text>
                                <Text style={[s.body, { fontSize: 15, lineHeight: 22, color: '#bbb' }]}>
                                    {hasWritten
                                        ? `Answer every question, then submit. The Proctor grades your written answers against the course material. ${data.quiz.passMark}% or better passes and opens the next ${unitWord.toLowerCase()}.`
                                        : `Answer every question, then submit. ${data.quiz.passMark}% or better passes.`}
                                </Text>
                                {best && (
                                    <Text style={[s.meta, { color: best.status === 'passed' ? GREEN : GOLD }]}>
                                        Best so far: {best.score}%{best.status === 'passed' ? ', passed' : ''}
                                    </Text>
                                )}
                            </View>
                        )}

                        {questions.map((q, i) => {
                            const g = gradeOf(i);
                            const r = revealOf(i);
                            const locked = !!graded || busy === 'submit';
                            return (
                                <View key={i} style={{ marginBottom: 26, gap: 10 }}>
                                    <View style={{ flexDirection: 'row', gap: 10 }}>
                                        <Text style={{ color: GOLD, fontSize: 15, fontWeight: '700', lineHeight: 23 }}>{i + 1}.</Text>
                                        <View style={{ flex: 1, gap: 4 }}>
                                            <Prose text={q.question} style={{ fontSize: 16, color: '#fff' }} />
                                            {q.type === 'msq' && <Text style={[s.meta, { fontStyle: 'italic' }]}>Select all that apply</Text>}
                                        </View>
                                    </View>

                                    {q.type === 'open' ? (
                                        <>
                                            <TextInput
                                                value={typeof answers[i] === 'string' ? (answers[i] as string) : ''}
                                                onChangeText={(t: string) => setAnswer(i, t)}
                                                editable={!locked}
                                                multiline
                                                placeholder="Write your answer here"
                                                placeholderTextColor="#666"
                                                textAlignVertical="top"
                                                style={{
                                                    minHeight: 110, backgroundColor: CARD, borderRadius: 10, borderWidth: 1,
                                                    borderColor: '#c9a84c33', color: BODY, fontSize: 16, lineHeight: 23,
                                                    padding: 12, opacity: locked ? 0.75 : 1,
                                                }}
                                            />
                                            {!graded && typeof answers[i] === 'string' && (answers[i] as string).trim().length > 0
                                                && (answers[i] as string).trim().length < MIN_WRITTEN && (
                                                <Text style={s.meta}>{MIN_WRITTEN - (answers[i] as string).trim().length} more characters needed</Text>
                                            )}
                                        </>
                                    ) : (
                                        <View style={{ gap: 8 }}>
                                            {q.options.map((opt, oi) => {
                                                const chosen = q.type === 'mc' ? answers[i] === oi : Array.isArray(answers[i]) && (answers[i] as number[]).includes(oi);
                                                const right = !!r && r.correct.includes(oi);
                                                const color = graded ? (right ? GREEN : chosen ? RED : '#2f3550') : chosen ? GOLD : '#2f3550';
                                                const icon = q.type === 'mc'
                                                    ? (chosen ? 'radio-button-on' : 'radio-button-off')
                                                    : (chosen ? 'checkbox' : 'square-outline');
                                                return (
                                                    <TouchableOpacity
                                                        key={oi}
                                                        disabled={locked}
                                                        activeOpacity={0.8}
                                                        onPress={() => (q.type === 'mc' ? setAnswer(i, oi) : toggle(i, oi))}
                                                        style={{
                                                            flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12,
                                                            borderRadius: 10, borderWidth: 1, borderColor: color,
                                                            backgroundColor: graded && right ? '#5fbf7f14' : graded && chosen ? '#d9776b14' : CARD,
                                                        }}
                                                        accessibilityRole={q.type === 'mc' ? 'radio' : 'checkbox'}
                                                        accessibilityState={{ checked: chosen, disabled: locked }}
                                                    >
                                                        <Ionicons name={icon as any} size={18} color={chosen || right ? (graded ? (right ? GREEN : RED) : GOLD) : MUTED} style={{ marginTop: 2 }} />
                                                        <Text style={{ flex: 1, color: BODY, fontSize: 15, lineHeight: 22 }}>{opt}</Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    )}

                                    {g && (
                                        <View style={{ borderLeftWidth: 2, borderLeftColor: '#c9a84c55', paddingLeft: 12, gap: 8 }}>
                                            <Text style={[s.badgeText, { color: VERDICT_COLOR[g.verdict] }]}>{VERDICT_LABEL[g.verdict]}</Text>
                                            {g.feedback ? <Prose text={g.feedback} style={{ fontSize: 15, lineHeight: 22, color: '#bbb' }} /> : null}
                                            {r?.answer ? (
                                                <View style={{ gap: 2 }}>
                                                    <Text style={s.kicker}>Reference answer</Text>
                                                    <Prose text={r.answer} style={{ fontSize: 15, lineHeight: 22, color: WARM }} />
                                                </View>
                                            ) : graded?.held && q.type === 'open' ? (
                                                <Text style={[s.meta, { fontStyle: 'italic' }]}>{HELD_ANSWER_LINE}</Text>
                                            ) : null}
                                        </View>
                                    )}
                                </View>
                            );
                        })}

                        {!graded && (
                            <View style={{ gap: 10, marginTop: 4 }}>
                                {submitError && (
                                    <View style={s.notice}><Text style={s.noticeText}>{submitError}</Text></View>
                                )}
                                <TouchableOpacity
                                    style={[s.primaryButton, (remaining > 0 || busy) && { opacity: 0.45 }]}
                                    disabled={remaining > 0 || busy !== null}
                                    onPress={submit}
                                >
                                    {busy === 'submit'
                                        ? <ActivityIndicator color="#1a1a2e" />
                                        : <Text style={s.primaryButtonText}>Submit the quiz</Text>}
                                </TouchableOpacity>
                                <Text style={[s.meta, { textAlign: 'center' }]}>
                                    {busy === 'submit'
                                        ? hasWritten ? 'The Proctor is reading your answers. This can take a minute.' : 'Grading…'
                                        : remaining > 0 ? `${remaining} ${remaining === 1 ? 'question' : 'questions'} left to answer` : 'Ready to submit'}
                                </Text>
                            </View>
                        )}
                    </ScrollView>
                </KeyboardAvoidingView>
            )}
        </SafeAreaView>
    );
}
