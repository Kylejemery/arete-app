import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { BookNote } from '@/lib/bookNotes';
import PassageQuestionBlock from './PassageQuestionBlock';

// Focus, under Currently Reading: the passage kept most recently, with the
// Cabinet's question on it. Tapping the passage opens its book's notes.
// Web twin: web/src/components/KeptPassageCard.tsx.
export default function KeptPassageCard({
  note,
  onUpdated,
  onOpenBook,
}: {
  note: BookNote;
  onUpdated: (note: BookNote) => void;
  onOpenBook: (note: BookNote) => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>Passage you kept</Text>
      <TouchableOpacity onPress={() => onOpenBook(note)} activeOpacity={0.8} accessibilityLabel={`Notes for ${note.book_title}`}>
        <View style={styles.quoteRule}>
          <Text style={styles.quoteText} numberOfLines={4}>{note.body}</Text>
        </View>
        <Text style={styles.source} numberOfLines={1}>
          {note.book_title}{note.page != null ? `, p. ${note.page}` : ''}
        </Text>
      </TouchableOpacity>
      <PassageQuestionBlock note={note} onUpdated={onUpdated} compact />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(201,168,76,0.33)',
    borderLeftWidth: 3,
    borderLeftColor: '#c9a84c',
    padding: 18,
    marginBottom: 20,
  },
  kicker: { color: '#c9a84c', fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase', fontWeight: '600', marginBottom: 10 },
  quoteRule: { borderLeftWidth: 2, borderLeftColor: 'rgba(201,168,76,0.5)', paddingLeft: 12 },
  quoteText: { color: '#e0d5b5', fontStyle: 'italic', fontSize: 14, lineHeight: 22 },
  source: { color: '#888', fontSize: 12, marginTop: 6 },
});
