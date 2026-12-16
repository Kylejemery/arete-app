import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { paywallRoute } from '@/lib/paywall';
import {
    getAcademyCatalog, getLastLesson,
    type AcademyCatalog, type AcademyCourse, type LastLesson,
} from '@/lib/academyNative';
import { groupAcademyCourses } from '@/lib/academyGroups';
import { GOLD, MUTED, WARM, academy as s } from '@/components/academy/AcademyUI';
import { goBack } from '@/lib/navigation';

/**
 * The Academy's courses, as native screens. The course text comes from the
 * Academy site (lib/academyNative). Free members see the whole catalog and
 * open PHIL 701; a Premium course sends them to the app's paywall.
 *
 * The list is in two groups: the Stoic courses (the sequence, logic, the
 * languages) and, a little apart, "Reading deeply", the book seminars. The
 * groups come with the catalog (lib/academyGroups).
 */
export default function CoursesScreen() {
    const router = useRouter();
    const [catalog, setCatalog] = useState<AcademyCatalog | null>(null);
    const [last, setLast] = useState<LastLesson | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async (fresh: boolean) => {
        try {
            const [c, l] = await Promise.all([getAcademyCatalog(fresh), getLastLesson()]);
            setCatalog(c);
            setLast(l);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'The Academy could not be reached.');
        }
    }, []);

    useFocusEffect(useCallback(() => { load(false); }, [load]));

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await load(true);
        setRefreshing(false);
    }, [load]);

    const openCourse = (course: AcademyCourse) => {
        if (!course.canOpen) {
            router.push(paywallRoute('academy_upgrade'));
            return;
        }
        if (course.track === 'seminar') {
            router.push(`/seminars/${course.id}` as any);
            return;
        }
        if (!course.native) {
            router.push({ pathname: '/academy', params: { path: `/dashboard/courses/${course.id}` } } as any);
            return;
        }
        router.push(`/courses/${course.id}` as any);
    };

    return (
        <SafeAreaView style={s.screen}>
            <View style={s.header}>
                <TouchableOpacity onPress={() => goBack()} style={s.headerButton} hitSlop={8}>
                    <Ionicons name="chevron-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={s.headerTitle}>Courses</Text>
                <TouchableOpacity
                    onPress={() => router.push('/academy' as any)}
                    style={s.headerButton}
                    hitSlop={8}
                    accessibilityLabel="Open the full Academy"
                >
                    <Ionicons name="globe-outline" size={20} color={GOLD} />
                </TouchableOpacity>
            </View>

            {!catalog && !error ? (
                <View style={s.center}>
                    <ActivityIndicator size="large" color={GOLD} />
                    <Text style={s.waiting}>Entering the Academy…</Text>
                </View>
            ) : (
                <ScrollView
                    contentContainerStyle={s.scroll}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={GOLD} />}
                >
                    {error && (
                        <View style={s.notice}>
                            <Text style={s.noticeText}>{error}</Text>
                            <TouchableOpacity onPress={() => load(true)} hitSlop={8}>
                                <Text style={s.link}>Try again</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {last && catalog && (
                        <TouchableOpacity
                            style={[s.card, s.cardEmphasis]}
                            activeOpacity={0.85}
                            onPress={() => router.push(`/courses/${last.courseId}/${last.sessionId}` as any)}
                        >
                            <Text style={s.kicker}>Continue</Text>
                            <Text style={s.cardTitle}>{last.title}</Text>
                            <Text style={s.meta}>{last.courseCode} · Session {last.sessionId}</Text>
                        </TouchableOpacity>
                    )}

                    {catalog && groupAcademyCourses(catalog.courses, catalog.groups).map((group, groupIndex) => (
                        <View
                            key={group.id}
                            style={groupIndex === 0
                                ? { marginTop: 22 }
                                : { marginTop: 34, paddingTop: 26, borderTopWidth: 1, borderTopColor: '#c9a84c33' }}
                        >
                            <Text style={{ color: WARM, fontSize: 21, fontWeight: '700' }} accessibilityRole="header">{group.title}</Text>
                            {group.note ? (
                                <Text style={{ color: MUTED, fontSize: 13, lineHeight: 19, marginTop: 4 }}>{group.note}</Text>
                            ) : null}
                            {group.sections.map(section => (
                                <View key={section.title || group.id} style={{ marginTop: 16 }}>
                                    {section.title ? <Text style={s.sectionTitle}>{section.title}</Text> : null}
                                    {section.courses.map(course => (
                                        <TouchableOpacity
                                            key={course.id}
                                            style={[s.card, !course.canOpen && s.cardMuted]}
                                            activeOpacity={0.85}
                                            onPress={() => openCourse(course)}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${course.code}, ${course.title}${course.canOpen ? '' : ', Arete Premium'}`}
                                        >
                                            <View style={s.row}>
                                                <Text style={s.kicker}>{course.code}</Text>
                                                {!course.canOpen ? (
                                                    <View style={s.badge}>
                                                        <Ionicons name="lock-closed" size={10} color={GOLD} />
                                                        <Text style={s.badgeText}>Premium</Text>
                                                    </View>
                                                ) : !course.native && course.track !== 'seminar' ? (
                                                    <Text style={s.meta}>On the web</Text>
                                                ) : course.openAccess && !catalog.standing.isPremium ? (
                                                    <Text style={s.meta}>Open to everyone</Text>
                                                ) : null}
                                            </View>
                                            <Text style={s.cardTitle}>{course.title}</Text>
                                            {course.description ? (
                                                <Text style={s.body} numberOfLines={3}>{course.description}</Text>
                                            ) : null}
                                            <Text style={s.meta}>
                                                {[course.term, course.sessions.length ? `${course.sessions.length} sessions` : null]
                                                    .filter(Boolean).join(' · ')}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            ))}
                        </View>
                    ))}

                    {catalog && (
                        <TouchableOpacity style={s.footerLink} onPress={() => router.push('/academy' as any)}>
                            <Text style={s.link}>The Practicum, papers, the Lexicon and more are in the full Academy</Text>
                        </TouchableOpacity>
                    )}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}
