import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { listBlocked, shortDate, unblockAuthor, type AgoraBlock } from '@/lib/agora';
import { GOLD } from '../../components/agora/AgoraUI';

/**
 * The readers you have blocked in the Agora. Their essays and comments are
 * hidden from you; unblocking brings them back.
 */
export default function BlockedScreen() {
    const router = useRouter();
    const [blocks, setBlocks] = useState<AgoraBlock[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        listBlocked()
            .then(b => { if (!cancelled) setBlocks(b); })
            .catch(() => { if (!cancelled) Alert.alert('The list could not be loaded.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    const unblock = (b: AgoraBlock) => {
        Alert.alert(`Unblock ${b.blocked_name}?`, 'Their essays and comments will appear for you again.', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Unblock',
                onPress: async () => {
                    try {
                        await unblockAuthor(b.blocked_id);
                        setBlocks(prev => prev.filter(x => x.blocked_id !== b.blocked_id));
                    } catch (err) {
                        Alert.alert('Not unblocked', err instanceof Error ? err.message : undefined);
                    }
                },
            },
        ]);
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn} hitSlop={8}>
                    <Ionicons name="arrow-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Blocked readers</Text>
                <View style={styles.headerBtn} />
            </View>
            {loading ? (
                <View style={styles.centered}><ActivityIndicator color={GOLD} /></View>
            ) : (
                <ScrollView contentContainerStyle={styles.content}>
                    <Text style={styles.subtitle}>
                        {blocks.length === 0
                            ? 'You have not blocked anyone.'
                            : 'You do not see their essays or comments in the Agora. They are not told.'}
                    </Text>
                    <View style={{ gap: 10 }}>
                        {blocks.map(b => (
                            <View key={b.blocked_id} style={styles.row}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.name}>{b.blocked_name}</Text>
                                    <Text style={styles.meta}>Blocked {shortDate(b.created_at)}</Text>
                                </View>
                                <TouchableOpacity onPress={() => unblock(b)} hitSlop={8}>
                                    <Text style={styles.unblock}>Unblock</Text>
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                </ScrollView>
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
    content: { padding: 16, paddingBottom: 48 },
    subtitle: { color: '#888', fontSize: 13, fontStyle: 'italic', marginBottom: 14, lineHeight: 19 },
    row: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        backgroundColor: '#16213e', borderRadius: 12, borderWidth: 1, borderColor: '#c9a84c22', padding: 16,
    },
    name: { color: GOLD, fontSize: 15, fontWeight: '600' },
    meta: { color: '#888', fontSize: 12, marginTop: 3 },
    unblock: { color: GOLD, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
});
