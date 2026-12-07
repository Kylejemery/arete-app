import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { BookNote } from '@/lib/bookNotes';
import { requestPassageQuestion, seedPassageIntoCabinet, withQuestion } from '@/lib/keptPassages';

// Passage to keep: the Cabinet's one question on a kept quote. With a
// question, it shows the question and who asks it, and Answer in the Cabinet
// puts it into the Cabinet thread and opens the Cabinet with the cursor in
// the box. Without one, Ask the Cabinet makes it (one model call, stored on
// the note). Used on the Focus card, in the keep sheet and on the book page;
// the notes board draws its own smaller version and shares useAnswerInCabinet.
// Web twin: web/src/components/PassageQuestionBlock.tsx.
export default function PassageQuestionBlock({
  note,
  onUpdated,
  onOpening,
  compact = false,
}: {
  note: BookNote;
  onUpdated?: (note: BookNote) => void;
  /** Called just before the Cabinet opens, so a sheet can close itself. */
  onOpening?: () => void;
  compact?: boolean;
}) {
  const answerInCabinet = useAnswerInCabinet();
  const [asking, setAsking] = useState(false);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);

  const ask = async () => {
    if (asking) return;
    setAsking(true);
    setFailed(false);
    const q = await requestPassageQuestion(note.id);
    setAsking(false);
    if (!q) {
      setFailed(true);
      return;
    }
    onUpdated?.(withQuestion(note, q));
  };

  const answer = async () => {
    if (opening) return;
    setOpening(true);
    const ok = await answerInCabinet(note, onOpening);
    setOpening(false);
    if (!ok) setFailed(true);
  };

  if (!note.question) {
    return (
      <View style={[styles.wrap, compact && styles.wrapCompact]}>
        {asking ? (
          <View style={styles.askingRow}>
            <ActivityIndicator size="small" color="#c9a84c" />
            <Text style={styles.askingText}>Your Cabinet is reading it…</Text>
          </View>
        ) : (
          <TouchableOpacity style={styles.ghost} onPress={ask} activeOpacity={0.8} accessibilityLabel="Ask the Cabinet a question about this passage">
            <Text style={styles.ghostText}>Ask the Cabinet</Text>
          </TouchableOpacity>
        )}
        {failed ? <Text style={styles.failed}>The Cabinet couldn't ask just now. Try again in a moment.</Text> : null}
      </View>
    );
  }

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <Text style={styles.question}>{note.question}</Text>
      <View style={styles.footer}>
        <Text style={styles.counselor}>{note.question_counselor_name || 'Your Cabinet'}</Text>
        <TouchableOpacity style={styles.answer} onPress={answer} disabled={opening} activeOpacity={0.8}>
          <Text style={styles.answerText}>{opening ? 'Opening…' : 'Answer in the Cabinet'}</Text>
        </TouchableOpacity>
      </View>
      {failed ? <Text style={styles.failed}>The Cabinet couldn't open just now. Try again in a moment.</Text> : null}
    </View>
  );
}

/**
 * Answer in the Cabinet: puts the question into the Cabinet thread as the
 * member who asked it, then opens the Cabinet with the cursor in the box.
 * Resolves false when the question could not be put there. Shared by the
 * block above and the notes board (components/BookBoard.tsx).
 */
export function useAnswerInCabinet() {
  const router = useRouter();
  return async (note: BookNote, onOpening?: () => void): Promise<boolean> => {
    const ok = await seedPassageIntoCabinet(note);
    if (!ok) return false;
    onOpening?.();
    // cabinetSeed folds the new line into the view and focuses the input.
    router.push({ pathname: '/(tabs)/cabinet', params: { cabinetSeed: '1' } } as any);
    return true;
  };
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12, gap: 8 },
  wrapCompact: { marginTop: 10 },
  question: { color: '#e0e0e0', fontSize: 15, lineHeight: 23 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  counselor: { flexShrink: 1, color: 'rgba(201,168,76,0.75)', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '600' },
  answer: { backgroundColor: '#c9a84c', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  answerText: { color: '#1a1a2e', fontSize: 10, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  ghost: { alignSelf: 'flex-start', borderWidth: 1, borderColor: 'rgba(201,168,76,0.5)', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 },
  ghostText: { color: '#c9a84c', fontSize: 10, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  askingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  askingText: { color: '#a0a0b0', fontSize: 13, fontStyle: 'italic' },
  failed: { color: '#e08a8a', fontSize: 12 },
});
