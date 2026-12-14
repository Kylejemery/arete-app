import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
    getAcademySeminar, getCourseProgress, seminarUnitLocked, toRoman,
    type AcademySeminar, type SessionStanding,
} from '@/lib/academyNative';
import { GOLD, MUTED, WARM, academy as s } from '@/components/academy/AcademyUI';
import SeminarBookCard from '@/components/academy/SeminarBookCard';
import { goBack } from '@/lib/navigation';
import { placeLabel, useDialoguePlaces } from '@/hooks/useSeminarDialogue';

/**
 * One Seminar Track course: its units in order, with the same gate as the
 * web classroom. Unit N opens when unit N-1's quiz is passed; a unit with no
 * questions does not gate.
 */
export default function SeminarScreen() {
    const router = useRouter();
    const { courseId } = useLocalSearchParams<{ courseId: string }>();
    const [data, setData] = useState<AcademySeminar | null>(null);
    const [progress, setProgress] = useState<Record<number, SessionStanding>>({});
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [bookReadThrough, setBookReadThrough] = useState(0);
    // How far through each unit's dialogue the member has read (hooks/useSeminarDialogue.ts).
    const dialogue = useDialoguePlaces(courseId);
    const reloadPlaces = dialogue.reload;

    const load = useCallback(async () => {
        try {
            const [sem, p] = await Promise.all([getAcademySeminar(courseId), getCourseProgress(courseId)]);
            setData(sem);
            setProgress(p);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'The Academy could not be reached.');
        }
    }, [courseId]);

    // Re-read progress on return: a passed quiz opens the next unit.
    useFocusEffect(useCallback(() => { load(); reloadPlaces(); }, [load, reloadPlaces]));

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    }, [load]);

    const units = data?.units ?? [];
    const admin = data?.admin === true;
    const gated = units.filter(u => u.questionCount > 0);
    const passedCount = gated.filter(u => progress[u.number]?.status === 'passed').length;
    const here = units.find(u => !seminarUnitLocked(units, u.number, progress, admin) && progress[u.number]?.status !== 'passed')
        ?? units[units.length - 1] ?? null;

    return (
        <SafeAreaView style={s.screen}>
            <View style={s.header}>
                <TouchableOpacity onPress={() => goBack('/courses')} style={s.headerButton} hitSlop={8} accessibilityLabel="Back">
                    <Ionicons name="chevron-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={s.headerTitle} numberOfLines={1}>{data?.course.code ?? 'Seminar'}</Text>
                <TouchableOpacity
                    onPress={() => router.push({ pathname: '/academy', params: { path: `/dashboard/courses/${courseId}` } } as any)}
                    style={s.headerButton}
                    hitSlop={8}
                    accessibilityLabel="Open this seminar on the Academy site"
                >
                    <Ionicons name="globe-outline" size={20} color={GOLD} />
                </TouchableOpacity>
            </View>

            {!data && !error ? (
                <View style={s.center}><ActivityIndicator size="large" color={GOLD} /></View>
            ) : (
                <ScrollView
                    contentContainerStyle={s.scroll}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={GOLD} />}
                >
                    {error && (
                        <View style={s.notice}>
                            <Text style={s.noticeText}>{error}</Text>
                            <TouchableOpacity onPress={load} hitSlop={8}><Text style={s.link}>Try again</Text></TouchableOpacity>
                        </View>
                    )}

                    {data && (
                        <>
                            <View style={s.row}>
                                <Text style={s.kicker}>{data.course.code} · Seminar</Text>
                                {data.course.draft ? (
                                    <View style={s.badge}><Text style={s.badgeText}>Draft</Text></View>
                                ) : null}
                            </View>
                            <Text style={[s.cardTitle, { fontSize: 24, lineHeight: 31, marginTop: 6 }]}>{data.course.title}</Text>
                            {data.course.subtitle ? (
                                <Text style={{ color: WARM, fontStyle: 'italic', fontSize: 15, marginTop: 4 }}>{data.course.subtitle}</Text>
                            ) : null}
                            {data.course.description ? (
                                <Text style={[s.body, { marginTop: 10, color: '#bbb' }]}>{data.course.description}</Text>
                            ) : null}
                            {data.course.counterposition ? (
                                <Text style={[s.meta, { marginTop: 10 }]}>
                                    This seminar reads a work the Academy holds as an opponent. Read it to answer it.
                                </Text>
                            ) : null}
                            {gated.length > 0 && (
                                <Text style={[s.meta, { marginTop: 12 }]}>{passedCount} of {gated.length} quizzes passed</Text>
                            )}

                            {data.course.book ? (
                                <SeminarBookCard courseId={courseId} work={data.course.book} onReadThrough={setBookReadThrough} />
                            ) : null}

                            {here && (
                                <TouchableOpacity
                                    style={[s.primaryButton, { marginTop: 18 }]}
                                    onPress={() => router.push(`/seminars/${courseId}/${here.number}` as any)}
                                >
                                    <Text style={s.primaryButtonText}>
                                        {passedCount === 0 && here.number === units[0]?.number
                                            ? `Begin with unit ${toRoman(here.number)}`
                                            : `Continue with unit ${toRoman(here.number)}`}
                                    </Text>
                                </TouchableOpacity>
                            )}

                            <View style={{ marginTop: 24 }}>
                                {units.length === 0 ? (
                                    <Text style={[s.meta, { textAlign: 'center' }]}>No units are open yet.</Text>
                                ) : units.map(u => {
                                    const lock = seminarUnitLocked(units, u.number, progress, admin);
                                    const result = progress[u.number];
                                    const passed = result?.status === 'passed';
                                    return (
                                        <TouchableOpacity
                                            key={u.number}
                                            style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 14 }, lock && s.cardMuted]}
                                            activeOpacity={0.85}
                                            disabled={lock}
                                            onPress={() => router.push(`/seminars/${courseId}/${u.number}` as any)}
                                            accessibilityLabel={`Unit ${u.number}, ${u.title}${passed ? ', passed' : lock ? ', locked' : ''}`}
                                        >
                                            <View style={{ width: 28, alignItems: 'center' }}>
                                                {passed ? (
                                                    <Ionicons name="checkmark-circle" size={22} color={GOLD} />
                                                ) : lock ? (
                                                    <Ionicons name="lock-closed-outline" size={18} color={MUTED} />
                                                ) : (
                                                    <Text style={{ color: GOLD, fontSize: 15, fontWeight: '700' }}>{toRoman(u.number)}</Text>
                                                )}
                                            </View>
                                            <View style={{ flex: 1, gap: 3 }}>
                                                <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600', lineHeight: 21 }}>{u.title}</Text>
                                                <Text style={s.meta}>
                                                    {passed
                                                        ? `Passed${typeof result?.score === 'number' ? ` · ${Math.round(result.score)}%` : ''}`
                                                        : lock
                                                            ? 'Opens when the previous quiz is passed'
                                                            : result?.status === 'failed'
                                                                ? 'Quiz not yet passed'
                                                                : u.questionCount > 0 ? 'Reading, seminar and quiz' : 'Reading and seminar'}
                                                    {u.number <= bookReadThrough ? ' · Book read' : ''}
                                                    {!lock && placeLabel(dialogue.places[u.number]) ? ` · ${placeLabel(dialogue.places[u.number])}` : ''}
                                                    {u.draft ? ' · Draft' : ''}
                                                </Text>
                                            </View>
                                            <Ionicons name="chevron-forward" size={16} color="#555" />
                                        </TouchableOpacity>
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
