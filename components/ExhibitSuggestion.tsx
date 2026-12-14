// The link under a Cabinet reply when a counselor recommends a Garden
// exhibit ([[EXHIBIT|slug]] on the server, server/lib/member-app-context.js).
// One tap opens the exhibit; the cross dismisses it. Nothing is saved.
import { useRouter } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { CabinetExhibit } from '@/services/claudeService';
import { logEvent } from '@/lib/events';

const BRANCH: Record<string, string> = { logic: 'Logic', physics: 'Physics', ethics: 'Ethics' };

export default function ExhibitSuggestion({ exhibit, onClose }: { exhibit: CabinetExhibit; onClose: () => void }) {
  const router = useRouter();
  const open = () => {
    logEvent('cabinet_exhibit_opened', { slug: exhibit.slug });
    onClose();
    router.push({ pathname: '/garden/[slug]', params: { slug: exhibit.slug } } as any);
  };
  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.main} onPress={open} accessibilityRole="link" accessibilityLabel={`Open ${exhibit.title} in the Garden`}>
        <Text style={styles.kicker}>In the Garden{exhibit.branch && BRANCH[exhibit.branch] ? ` · ${BRANCH[exhibit.branch]}` : ''}</Text>
        <Text style={styles.title}>{exhibit.title}</Text>
        <Text style={styles.link}>Open the exhibit</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onClose} accessibilityLabel="Dismiss" hitSlop={12}>
        <Text style={styles.close}>×</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16, marginBottom: 12, padding: 14, borderRadius: 14,
    backgroundColor: '#16213e', borderWidth: 1, borderColor: '#c9a84c44',
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
  },
  main: { flex: 1, gap: 4 },
  kicker: { color: '#c9a84c', fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '700' },
  title: { color: '#e0e0e0', fontSize: 16, fontWeight: '700' },
  link: { color: '#c9a84c', fontSize: 14, fontWeight: '600', marginTop: 2 },
  close: { color: '#888', fontSize: 20, lineHeight: 20 },
});
