import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import {
    dismissReport, getAgoraViewer, listOpenReports, listReviewQueue, paragraphs, publishEssay, readingMinutes,
    relativeTime, reportReasonLabel, returnEssay, shortDate, takeDownReported,
    type AgoraEssay, type AgoraReport,
} from '@/lib/agora';
import { GOLD, GoldButton, Kicker, s as ui } from '../../components/agora/AgoraUI';
import { goBack } from '@/lib/navigation';

/**
 * The editor's desk: readers' reports first (Apple expects a report to be
 * acted on within a day), then essays waiting to be read, oldest first.
 * Publish what belongs in the Agora; return the rest with a note. Editor only.
 */
function ago(iso: string): string {
    const t = relativeTime(iso);
    return t === 'now' ? 'just now' : /^\d+[mhd]$/.test(t) ? `${t} ago` : t;
}

export default function ReviewQueueScreen() {
    const router = useRouter();
    const [queue, setQueue] = useState<AgoraEssay[]>([]);
    const [reports, setReports] = useState<AgoraReport[]>([]);
    const [openId, setOpenId] = useState<string | null>(null);
    const [note, setNote] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const v = await getAgoraViewer();
                if (!v?.isEditor) { router.replace('/agora' as any); return; }
                const [q, r] = await Promise.all([listReviewQueue(), listOpenReports()]);
                if (!cancelled) { setQueue(q); setReports(r); }
            } catch {
                if (!cancelled) Alert.alert('The desk could not be reached.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [router]);

    const act = async (fn: () => Promise<void>, id: string) => {
        if (busy) return;
        setBusy(true);
        try {
            await fn();
            setQueue(q => q.filter(e => e.id !== id));
            setOpenId(null); setNote('');
        } catch (err) {
            Alert.alert('That did not go through', err instanceof Error ? err.message : undefined);
        } finally { setBusy(false); }
    };

    // Taking something down closes every open report on it, so reload the list.
    const decide = async (fn: () => Promise<void>) => {
        if (busy) return;
        setBusy(true);
        try {
            await fn();
            setReports(await listOpenReports());
        } catch (err) {
            Alert.alert('That did not go through', err instanceof Error ? err.message : undefined);
        } finally { setBusy(false); }
    };

    const takeDown = (r: AgoraReport) => {
        const what = r.target === 'comment'
            ? 'The comment is deleted.'
            : 'The essay leaves the Agora and goes back to its author with a note. Its comments go with it.';
        Alert.alert('Take this down?', what, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Take down', style: 'destructive', onPress: () => decide(() => takeDownReported(r)) },
        ]);
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => goBack('/agora')} style={styles.headerBtn} hitSlop={8}>
                    <Ionicons name="arrow-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>The review queue</Text>
                <View style={styles.headerBtn} />
            </View>

            {loading ? (
                <View style={styles.centered}><ActivityIndicator color={GOLD} /></View>
            ) : (
                <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={8}>
                    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                        {reports.length > 0 && (
                            <View style={{ marginBottom: 24 }}>
                                <Kicker style={{ marginBottom: 10 }}>
                                    {reports.length === 1 ? 'One report' : `${reports.length} reports`}
                                </Kicker>
                                <View style={{ gap: 12 }}>
                                    {reports.map(r => {
                                        const gone = r.target === 'comment' ? !r.comment_id : !r.essay_id;
                                        return (
                                            <View key={r.id} style={[styles.card, { borderColor: '#c9a84c55' }]}>
                                                <Kicker style={{ marginBottom: 8 }}>
                                                    {reportReasonLabel(r.reason)} · {ago(r.created_at)}
                                                </Kicker>
                                                <Text style={styles.cardAuthor}>
                                                    {r.target === 'comment' ? 'Comment' : 'Essay'} by {r.reported_name ?? 'a reader'}
                                                    {r.essay_title ? <Text style={styles.cardMeta}> · {r.essay_title}</Text> : null}
                                                </Text>
                                                {r.excerpt ? <Text style={styles.cardExcerpt} numberOfLines={8}>{r.excerpt}</Text> : null}
                                                {r.details ? <Text style={styles.reportNote}>The reader adds: {r.details}</Text> : null}
                                                {gone ? <Text style={styles.reportNote}>Already removed.</Text> : null}
                                                <View style={styles.reportActions}>
                                                    {r.target === 'essay' && r.essay_id && !gone ? (
                                                        <TouchableOpacity hitSlop={6}
                                                            onPress={() => router.push({ pathname: '/agora/[id]', params: { id: r.essay_id! } } as any)}>
                                                            <Text style={styles.reportLink}>Read</Text>
                                                        </TouchableOpacity>
                                                    ) : null}
                                                    <TouchableOpacity hitSlop={6} disabled={busy}
                                                        onPress={() => (gone ? decide(() => takeDownReported(r)) : takeDown(r))}>
                                                        <Text style={styles.reportLink}>{gone ? 'Close' : 'Take down'}</Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity hitSlop={6} disabled={busy} onPress={() => decide(() => dismissReport(r.id))}>
                                                        <Text style={[styles.reportLink, { color: '#888' }]}>Keep it up</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        )}

                        <Text style={styles.subtitle}>
                            {queue.length === 0 ? 'The desk is clear.' : queue.length === 1 ? 'One essay waiting.' : `${queue.length} essays waiting.`}
                        </Text>
                        <View style={{ gap: 12 }}>
                            {queue.map(e => {
                                const open = openId === e.id;
                                return (
                                    <View key={e.id} style={[styles.card, open && { borderColor: '#c9a84c88' }]}>
                                        <TouchableOpacity onPress={() => { setOpenId(open ? null : e.id); setNote(''); }} activeOpacity={0.85}>
                                            <Kicker style={{ marginBottom: 8 }}>
                                                Submitted {shortDate(e.submitted_at)} · {readingMinutes(e.body)} min
                                            </Kicker>
                                            <Text style={styles.cardTitle}>{e.title}</Text>
                                            <Text style={styles.cardAuthor}>
                                                {e.author_name}{e.tags.length ? <Text style={styles.cardMeta}> · {e.tags.join(' · ')}</Text> : null}
                                            </Text>
                                            {!open && e.excerpt ? <Text style={styles.cardExcerpt} numberOfLines={3}>{e.excerpt}</Text> : null}
                                        </TouchableOpacity>
                                        {open && (
                                            <>
                                                <View style={{ marginTop: 18 }}>
                                                    {paragraphs(e.body).map((p, i) => <Text key={i} style={styles.para}>{p}</Text>)}
                                                </View>
                                                <View style={styles.actions}>
                                                    <TextInput
                                                        value={note}
                                                        onChangeText={setNote}
                                                        placeholder="A note to the author, if you are returning it."
                                                        placeholderTextColor="#555"
                                                        multiline
                                                        style={[ui.input, { minHeight: 80, textAlignVertical: 'top', marginBottom: 12 }]}
                                                    />
                                                    <GoldButton label="Publish" onPress={() => act(() => publishEssay(e.id), e.id)} disabled={busy} />
                                                    <GoldButton
                                                        label="Return with note"
                                                        onPress={() => act(() => returnEssay(e.id, note), e.id)}
                                                        disabled={busy || !note.trim()}
                                                        secondary
                                                        style={{ marginTop: 10 }}
                                                    />
                                                </View>
                                            </>
                                        )}
                                    </View>
                                );
                            })}
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#1a1a2e' },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 14,
        borderBottomWidth: 1, borderBottomColor: '#c9a84c22',
    },
    headerBtn: { padding: 4, width: 40, alignItems: 'center' },
    headerTitle: { color: '#fff', fontSize: 16, fontWeight: '700', flex: 1, textAlign: 'center' },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 16, paddingBottom: 60 },
    subtitle: { color: '#888', fontSize: 13, fontStyle: 'italic', marginBottom: 14 },
    card: { backgroundColor: '#16213e', borderRadius: 12, borderWidth: 1, borderColor: '#c9a84c22', padding: 16 },
    cardTitle: { color: '#fff', fontSize: 16, fontWeight: '700', lineHeight: 22, marginBottom: 4 },
    cardAuthor: { color: GOLD, fontSize: 12, fontWeight: '600' },
    cardMeta: { color: '#888', fontWeight: '400' },
    cardExcerpt: { color: '#ccc', fontSize: 14, lineHeight: 21, marginTop: 8 },
    para: { color: '#e0e0e0', fontSize: 15, lineHeight: 24, marginBottom: 16 },
    actions: { borderTopWidth: 1, borderTopColor: '#c9a84c22', paddingTop: 16 },
    reportNote: { color: '#aaa', fontSize: 13, fontStyle: 'italic', lineHeight: 19, marginTop: 8 },
    reportActions: { flexDirection: 'row', gap: 20, marginTop: 14 },
    reportLink: { color: GOLD, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
});
