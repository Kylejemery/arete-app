import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { paywallRoute } from '@/lib/paywall';
import {
    furthestOpenSession, getAcademyCatalog, getCourseProgress, hasCompletedFast, lockReasonFor,
    type AcademyCourse, type AcademyStanding, type SessionStanding,
} from '@/lib/academyNative';
import { GOLD, MUTED, academy as s } from '@/components/academy/AcademyUI';
import { goBack } from '@/lib/navigation';

/**
 * One course: its sessions in order, with the quiz results and the
 * completion gate the web course page shows. A session opens in the native
 * reader; a locked one says what opens it.
 */
export default function CourseScreen() {
    const router = useRouter();
    const { courseId } = useLocalSearchParams<{ courseId: string }>();
    const [course, setCourse] = useState<AcademyCourse | null>(null);
    const [standing, setStanding] = useState<AcademyStanding | null>(null);
    const [progress, setProgress] = useState<Record<number, SessionStanding>>({});
    const [fast, setFast] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async (fresh: boolean) => {
        try {
            const catalog = await getAcademyCatalog(fresh);
            const c = catalog.courses.find(x => x.id === courseId) ?? null;
            if (!c) { setError('This course is not in the Academy.'); return; }
            const [p, f] = await Promise.all([
                getCourseProgress(c.id),
                c.id === 'phil-707' ? hasCompletedFast() : Promise.resolve(false),
            ]);
            setCourse(c);
            setStanding(catalog.standing);
            setProgress(p);
            setFast(f);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'The Academy could not be reached.');
        }
    }, [courseId]);

    // Re-read progress on return: a quiz taken on the web page opens the next session.
    useFocusEffect(useCallback(() => { load(false); }, [load]));

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await load(true);
        setRefreshing(false);
    }, [load]);

    const opts = { isAdmin: standing?.isAdmin === true, fastCompleted: fast };
    const passedCount = course ? course.sessions.filter(x => progress[x.id]?.status === 'passed').length : 0;
    const quizCount = course ? course.sessions.filter(x => x.hasQuiz).length : 0;
    const here = course ? furthestOpenSession(course, progress, opts) : null;

    return (
        <SafeAreaView style={s.screen}>
            <View style={s.header}>
                <TouchableOpacity onPress={() => goBack('/courses')} style={s.headerButton} hitSlop={8}>
                    <Ionicons name="chevron-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={s.headerTitle} numberOfLines={1}>{course?.code ?? 'Course'}</Text>
                <TouchableOpacity
                    onPress={() => router.push({ pathname: '/academy', params: { path: `/dashboard/courses/${courseId}` } } as any)}
                    style={s.headerButton}
                    hitSlop={8}
                    accessibilityLabel="Open this course on the Academy site"
                >
                    <Ionicons name="globe-outline" size={20} color={GOLD} />
                </TouchableOpacity>
            </View>

            {!course && !error ? (
                <View style={s.center}><ActivityIndicator size="large" color={GOLD} /></View>
            ) : (
                <ScrollView
                    contentContainerStyle={s.scroll}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={GOLD} />}
                >
                    {error && (
                        <View style={s.notice}>
                            <Text style={s.noticeText}>{error}</Text>
                            <TouchableOpacity onPress={() => load(true)} hitSlop={8}><Text style={s.link}>Try again</Text></TouchableOpacity>
                        </View>
                    )}

                    {course && (
                        <>
                            <Text style={s.kicker}>{course.code} · {course.term}</Text>
                            <Text style={[s.cardTitle, { fontSize: 24, lineHeight: 31, marginTop: 6 }]}>{course.title}</Text>
                            {course.description ? <Text style={[s.body, { marginTop: 10, color: '#bbb' }]}>{course.description}</Text> : null}
                            {quizCount > 0 && (
                                <Text style={[s.meta, { marginTop: 12 }]}>
                                    {passedCount} of {quizCount} quizzes passed
                                </Text>
                            )}

                            {!course.canOpen ? (
                                <TouchableOpacity
                                    style={[s.primaryButton, { marginTop: 18 }]}
                                    onPress={() => router.push(paywallRoute('academy_upgrade'))}
                                >
                                    <Text style={s.primaryButtonText}>Open with Arete Premium</Text>
                                </TouchableOpacity>
                            ) : here !== null && (
                                <TouchableOpacity
                                    style={[s.primaryButton, { marginTop: 18 }]}
                                    onPress={() => router.push(`/courses/${course.id}/${here}` as any)}
                                >
                                    <Text style={s.primaryButtonText}>
                                        {passedCount === 0 && here === course.sessions[0]?.id ? 'Begin with session 1' : `Continue with session ${here}`}
                                    </Text>
                                </TouchableOpacity>
                            )}

                            <View style={{ marginTop: 24 }}>
                                {course.sessions.map((x, i) => {
                                    const lock = course.canOpen ? lockReasonFor(course, x.id, progress, opts) : null;
                                    const result = progress[x.id];
                                    const passed = result?.status === 'passed';
                                    const newBlock = x.block && x.block !== course.sessions[i - 1]?.block;
                                    return (
                                        <Fragment key={x.id}>
                                            {newBlock ? <Text style={[s.sectionTitle, { marginTop: i === 0 ? 0 : 16 }]}>{x.block}</Text> : null}
                                            <TouchableOpacity
                                                style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 14 }, lock && s.cardMuted]}
                                                activeOpacity={0.85}
                                                disabled={!course.canOpen || !!lock}
                                                onPress={() => router.push(`/courses/${course.id}/${x.id}` as any)}
                                                accessibilityLabel={`Session ${x.id}, ${x.title}${passed ? ', passed' : lock ? ', locked' : ''}`}
                                            >
                                                <View style={{ width: 28, alignItems: 'center' }}>
                                                    {passed ? (
                                                        <Ionicons name="checkmark-circle" size={22} color={GOLD} />
                                                    ) : lock ? (
                                                        <Ionicons name="lock-closed-outline" size={18} color={MUTED} />
                                                    ) : (
                                                        <Text style={{ color: GOLD, fontSize: 15, fontWeight: '700' }}>{x.id}</Text>
                                                    )}
                                                </View>
                                                <View style={{ flex: 1, gap: 3 }}>
                                                    <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600', lineHeight: 21 }}>{x.title}</Text>
                                                    <Text style={s.meta}>
                                                        {passed
                                                            ? `Passed${typeof result?.score === 'number' ? ` · ${Math.round(result.score)}%` : ''}`
                                                            : lock === 'fast'
                                                                ? 'Opens once your fast is logged and reviewed'
                                                                : lock
                                                                    ? 'Opens when the previous quiz is passed'
                                                                    : result?.status === 'failed'
                                                                        ? 'Quiz not yet passed'
                                                                        : x.hasQuiz ? 'Lesson and quiz' : 'Lesson'}
                                                    </Text>
                                                </View>
                                                <Ionicons name="chevron-forward" size={16} color="#555" />
                                            </TouchableOpacity>
                                        </Fragment>
                                    );
                                })}
                            </View>
                        </>
                    )}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}
