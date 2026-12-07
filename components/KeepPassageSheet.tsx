import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { bookKey, type BookNote } from '@/lib/bookNotes';
import { keepPassage, requestPassageQuestion, withQuestion } from '@/lib/keptPassages';
import PassageQuestionBlock from './PassageQuestionBlock';

// Passage to keep, from the Focus timer card. Pick the book (the one selected
// for the timer by default), paste or type the line, keep the page. Saving
// keeps it as a quote note on that book, then asks the Cabinet one question
// about it, shown here with Answer in the Cabinet.
// Web twin: web/src/components/KeepPassageSheet.tsx.
export default function KeepPassageSheet({
  visible,
  books,
  initialBookId,
  onClose,
  onKept,
  onUpdated: onNoteUpdated,
}: {
  visible: boolean;
  books: any[];
  initialBookId?: string | null;
  onClose: () => void;
  /** Called once, with the note, when it is kept. */
  onKept: (note: BookNote) => void;
  /** Called when the kept note's question arrives. */
  onUpdated: (note: BookNote) => void;
}) {
  const [bookId, setBookId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [page, setPage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [kept, setKept] = useState<BookNote | null>(null);

  const book = books.find(b => b.id === bookId) ?? null;

  // Fresh sheet each time it opens: the timer's book, its current page.
  useEffect(() => {
    if (!visible) return;
    const start = books.find(b => b.id === initialBookId) ?? books[0] ?? null;
    setBookId(start?.id ?? null);
    setPage(start?.currentPage ? String(start.currentPage) : '');
    setText('');
    setError(null);
    setSaving(false);
    setAsking(false);
    setKept(null);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickBook = (b: any) => {
    setBookId(b.id);
    setPage(b.currentPage ? String(b.currentPage) : '');
  };

  const save = async () => {
    if (saving || !book) return;
    const body = text.trim();
    if (!body) {
      setError('Write or paste the passage first.');
      return;
    }
    const pageNum = page.trim() === '' ? null : parseInt(page, 10);
    if (pageNum != null && (Number.isNaN(pageNum) || pageNum < 0)) {
      setError('Enter a page number, or leave it blank.');
      return;
    }
    setError(null);
    setSaving(true);
    const note = await keepPassage(
      { key: bookKey(book), title: String(book.title), author: book.author ? String(book.author) : null },
      body,
      pageNum,
    );
    setSaving(false);
    if (!note) {
      setError('The passage could not be kept. Try again in a moment.');
      return;
    }
    setKept(note);
    onKept(note);
    setAsking(true);
    const q = await requestPassageQuestion(note.id);
    setAsking(false);
    if (q) {
      const withQ = withQuestion(note, q);
      setKept(withQ);
      onNoteUpdated(withQ);
    }
  };

  const onUpdated = (n: BookNote) => {
    setKept(n);
    onNoteUpdated(n);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
              <Text style={styles.title}>Keep a passage</Text>

              {!kept ? (
                <>
                  {books.length > 1 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                      {books.map(b => (
                        <TouchableOpacity
                          key={b.id}
                          style={[styles.chip, b.id === bookId && styles.chipOn]}
                          onPress={() => pickBook(b)}
                        >
                          <Text style={[styles.chipText, b.id === bookId && styles.chipTextOn]} numberOfLines={1}>{b.title}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                  {books.length === 1 && book ? <Text style={styles.subtitle}>{book.title}</Text> : null}
                  <TextInput
                    style={[styles.input, styles.passageInput]}
                    placeholder="The line you want to keep"
                    placeholderTextColor="#888"
                    value={text}
                    onChangeText={setText}
                    multiline
                    autoFocus
                    textAlignVertical="top"
                  />
                  <TextInput
                    style={[styles.input, styles.pageInput]}
                    placeholder="Page"
                    placeholderTextColor="#888"
                    keyboardType="number-pad"
                    value={page}
                    onChangeText={setPage}
                  />
                  <Text style={styles.hint}>One of your Cabinet will ask you a question about it.</Text>
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <View style={styles.buttons}>
                    <TouchableOpacity style={styles.cancel} onPress={onClose}>
                      <Text style={styles.cancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.save, (!book || saving) && { opacity: 0.6 }]} onPress={save} disabled={!book || saving}>
                      <Text style={styles.saveText}>{saving ? 'Keeping…' : 'Keep it'}</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.subtitle}>
                    Kept in {kept.book_title}{kept.page != null ? `, page ${kept.page}` : ''}.
                  </Text>
                  <View style={styles.quoteRule}>
                    <Text style={styles.quoteText} numberOfLines={6}>{kept.body}</Text>
                  </View>
                  {asking ? (
                    <View style={styles.askingRow}>
                      <ActivityIndicator size="small" color="#c9a84c" />
                      <Text style={styles.askingText}>Your Cabinet is reading it…</Text>
                    </View>
                  ) : (
                    <PassageQuestionBlock note={kept} onUpdated={onUpdated} onOpening={onClose} />
                  )}
                  <View style={styles.buttons}>
                    <TouchableOpacity style={styles.cancel} onPress={onClose}>
                      <Text style={styles.cancelText}>Done</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  card: { backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 25, maxHeight: '90%' },
  title: { color: '#c9a84c', fontSize: 20, fontWeight: 'bold' },
  subtitle: { color: '#888', fontSize: 14 },
  chip: { borderWidth: 1, borderColor: '#c9a84c55', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, maxWidth: 220 },
  chipOn: { backgroundColor: '#c9a84c', borderColor: '#c9a84c' },
  chipText: { color: '#c9a84c', fontSize: 13 },
  chipTextOn: { color: '#1a1a2e', fontWeight: '600' },
  input: { backgroundColor: '#1a1a2e', borderRadius: 10, padding: 12, color: '#fff', fontSize: 15, borderWidth: 1, borderColor: '#c9a84c33' },
  passageInput: { minHeight: 120, fontStyle: 'italic', lineHeight: 22 },
  pageInput: { width: 110 },
  hint: { color: '#888', fontSize: 12, fontStyle: 'italic' },
  error: { color: '#e08a8a', fontSize: 13 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 5 },
  cancel: { padding: 12, paddingHorizontal: 20 },
  cancelText: { color: '#888', fontSize: 15 },
  save: { backgroundColor: '#c9a84c', borderRadius: 10, padding: 12, paddingHorizontal: 25 },
  saveText: { color: '#1a1a2e', fontSize: 15, fontWeight: 'bold' },
  quoteRule: { borderLeftWidth: 3, borderLeftColor: '#c9a84c', paddingLeft: 12 },
  quoteText: { color: '#e0d5b5', fontStyle: 'italic', fontSize: 14, lineHeight: 22 },
  askingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  askingText: { color: '#a0a0b0', fontSize: 13, fontStyle: 'italic' },
});
