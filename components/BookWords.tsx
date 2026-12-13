import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {
  addBookWord,
  cleanWord,
  defineBookWord,
  deleteBookWord,
  lookupWord,
  sortWords,
  SOURCE_LABEL,
  updateBookWord,
  type BookWord,
} from '@/lib/bookWords';

/**
 * A book's word list, opened from the Words chip on the book's page. The
 * reader types a word they did not know; it is saved at once and then looked
 * up in a free dictionary (lib/bookWords.ts), and the definition is saved
 * beside it. Each word can be edited, looked up again or deleted. The web
 * twin is web/src/components/BookWords.tsx.
 */

interface Props {
  visible: boolean;
  onClose: () => void;
  book: { key: string; title: string; author: string | null };
  words: BookWord[];
  setWords: (update: (prev: BookWord[]) => BookWord[]) => void;
}

const GOLD = '#c9a84c';

export default function BookWords({ visible, onClose, book, words, setWords }: Props) {
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState('');

  // Inline editor for one word.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWord, setEditWord] = useState('');
  const [editDef, setEditDef] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editLooking, setEditLooking] = useState(false);
  const [editSource, setEditSource] = useState<BookWord['source']>(null);
  const [editPos, setEditPos] = useState<string | null>(null);

  const replace = (w: BookWord) => setWords(prev => sortWords(prev.map(x => (x.id === w.id ? w : x))));
  const setBusy = (id: string, on: boolean) =>
    setPending(prev => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const define = async (w: BookWord) => {
    setBusy(w.id, true);
    const saved = await defineBookWord(w);
    setBusy(w.id, false);
    if (saved) replace(saved);
    if (!saved?.definition) setNotice(`No dictionary had "${w.word}". You can look again or write a definition.`);
  };

  const add = async () => {
    const word = cleanWord(draft);
    if (!word) return;
    setNotice('');
    setAdding(true);
    const res = await addBookWord(book, word);
    setAdding(false);
    if (!res.ok) {
      setNotice(res.reason === 'duplicate'
        ? `"${word}" is already on this book's list.`
        : 'The word could not be saved. Try again in a moment.');
      return;
    }
    setDraft('');
    setWords(prev => sortWords([res.word, ...prev]));
    define(res.word);
  };

  const openEdit = (w: BookWord) => {
    setNotice('');
    setEditingId(w.id);
    setEditWord(w.word);
    setEditDef(w.definition ?? '');
    setEditSource(w.source);
    setEditPos(w.part_of_speech);
  };

  const lookAgainInEditor = async () => {
    setEditLooking(true);
    const found = await lookupWord(editWord);
    setEditLooking(false);
    if (!found) {
      setNotice(`No dictionary had "${cleanWord(editWord)}".`);
      return;
    }
    setNotice('');
    setEditDef(found.definition);
    setEditSource(found.source);
    setEditPos(found.partOfSpeech);
  };

  const saveEdit = async (original: BookWord) => {
    const word = cleanWord(editWord);
    if (!word) {
      setNotice('Write the word first.');
      return;
    }
    const def = editDef.trim();
    const defChanged = def !== (original.definition ?? '');
    const wordChanged = word !== original.word;
    // A definition the reader typed is theirs ('reader'); one fetched in the
    // editor keeps its dictionary's name and part of speech.
    const fields: Parameters<typeof updateBookWord>[1] = { word };
    if (defChanged) {
      const typed = editSource === 'reader';
      fields.definition = def || null;
      fields.source = def ? (typed ? 'reader' : editSource) : null;
      fields.part_of_speech = def ? (typed ? original.part_of_speech : editPos) : null;
    }
    setEditSaving(true);
    const saved = await updateBookWord(original.id, fields);
    setEditSaving(false);
    if (!saved) {
      setNotice(wordChanged
        ? 'Not saved. That word may already be on this list.'
        : 'The word could not be saved. Try again in a moment.');
      return;
    }
    replace(saved);
    setEditingId(null);
    // A new word with the old definition left alone: look the new word up.
    if (wordChanged && !defChanged) define(saved);
  };

  const remove = (w: BookWord) => {
    Alert.alert(`Delete "${w.word}"?`, 'It goes from this book\'s word list.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          if (await deleteBookWord(w.id)) {
            setWords(prev => prev.filter(x => x.id !== w.id));
            setEditingId(null);
          } else {
            setNotice('The word could not be deleted. Try again in a moment.');
          }
        },
      },
    ]);
  };

  const close = () => {
    setEditingId(null);
    setNotice('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={styles.headRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Words</Text>
                <Text style={styles.subtitle} numberOfLines={1}>{book.title}</Text>
              </View>
              <TouchableOpacity onPress={close} hitSlop={12} accessibilityLabel="Close words">
                <Ionicons name="close" size={24} color="#888" />
              </TouchableOpacity>
            </View>

            <View style={styles.addRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="A word you didn't know"
                placeholderTextColor="#888"
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={add}
                returnKeyType="done"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={[styles.addBtn, (!cleanWord(draft) || adding) && { opacity: 0.5 }]}
                onPress={add}
                disabled={!cleanWord(draft) || adding}
                accessibilityLabel="Add word"
              >
                <Text style={styles.addBtnText}>{adding ? 'Adding' : 'Add'}</Text>
              </TouchableOpacity>
            </View>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
              {words.length === 0 ? (
                <Text style={styles.empty}>
                  No words yet. Add one you met in this book and its definition is saved with it.
                </Text>
              ) : (
                words.map(w => {
                  const busy = pending.has(w.id);
                  if (editingId === w.id) {
                    return (
                      <View key={w.id} style={styles.wordCard}>
                        <TextInput
                          style={styles.input}
                          value={editWord}
                          onChangeText={setEditWord}
                          placeholder="Word"
                          placeholderTextColor="#888"
                          autoCapitalize="none"
                          autoCorrect={false}
                        />
                        <TextInput
                          style={[styles.input, styles.defInput]}
                          value={editDef}
                          onChangeText={t => { setEditDef(t); setEditSource('reader'); }}
                          placeholder="Definition"
                          placeholderTextColor="#888"
                          multiline
                          textAlignVertical="top"
                        />
                        <View style={styles.editActions}>
                          <TouchableOpacity onPress={lookAgainInEditor} disabled={editLooking} style={styles.actionBtn}>
                            <Ionicons name="search-outline" size={15} color={GOLD} />
                            <Text style={styles.actionText}>{editLooking ? 'Looking' : 'Look up again'}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => remove(w)} style={styles.actionBtn}>
                            <Ionicons name="trash-outline" size={15} color="#ff6b6b" />
                            <Text style={[styles.actionText, { color: '#ff6b6b' }]}>Delete</Text>
                          </TouchableOpacity>
                        </View>
                        <View style={styles.buttons}>
                          <TouchableOpacity style={styles.cancel} onPress={() => { setEditingId(null); setNotice(''); }}>
                            <Text style={styles.cancelText}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.save} onPress={() => saveEdit(w)} disabled={editSaving}>
                            <Text style={styles.saveText}>{editSaving ? 'Saving' : 'Save'}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  }
                  return (
                    <TouchableOpacity
                      key={w.id}
                      style={styles.wordCard}
                      onPress={() => openEdit(w)}
                      activeOpacity={0.8}
                      accessibilityLabel={`Edit ${w.word}`}
                    >
                      <View style={styles.wordTop}>
                        <Text style={styles.word}>{w.word}</Text>
                        {w.part_of_speech && w.source !== 'reader' ? (
                          <Text style={styles.pos}>{w.part_of_speech}</Text>
                        ) : null}
                      </View>
                      {busy ? (
                        <View style={styles.lookingRow}>
                          <ActivityIndicator size="small" color={GOLD} />
                          <Text style={styles.looking}>Looking it up</Text>
                        </View>
                      ) : w.definition ? (
                        <>
                          <Text style={styles.def}>{w.definition}</Text>
                          {w.source ? <Text style={styles.source}>{SOURCE_LABEL[w.source]}</Text> : null}
                        </>
                      ) : (
                        <View style={styles.missingRow}>
                          <Text style={styles.missing}>No definition found.</Text>
                          <TouchableOpacity onPress={() => define(w)} hitSlop={8}>
                            <Text style={styles.missingAction}>Look again</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => openEdit(w)} hitSlop={8}>
                            <Text style={styles.missingAction}>Write one</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  card: {
    backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 22, paddingBottom: 34, maxHeight: '88%',
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  title: { color: GOLD, fontSize: 18, fontWeight: '700' },
  subtitle: { color: '#888', fontSize: 13, marginTop: 4 },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    backgroundColor: '#1a1a2e', color: '#fff', borderRadius: 10, padding: 12,
    fontSize: 15, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(201,168,76,0.2)',
  },
  defInput: { minHeight: 90 },
  addBtn: { backgroundColor: GOLD, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 13 },
  addBtnText: { color: '#1a1a2e', fontSize: 15, fontWeight: '700' },
  notice: { color: '#e0b46c', fontSize: 13, lineHeight: 19, marginTop: 8 },
  list: { marginTop: 14 },
  empty: { color: '#888', fontStyle: 'italic', fontSize: 14, lineHeight: 21, textAlign: 'center', marginVertical: 16 },
  wordCard: {
    backgroundColor: '#1a1a2e', borderRadius: 12, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: 'rgba(201,168,76,0.12)',
  },
  wordTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 6 },
  word: { color: '#fff', fontSize: 17, fontWeight: '700' },
  pos: { color: GOLD, fontSize: 12, fontStyle: 'italic' },
  def: { color: '#e0e0e0', fontSize: 14, lineHeight: 21 },
  source: { color: '#777', fontSize: 11, marginTop: 6, letterSpacing: 0.5 },
  lookingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  looking: { color: '#888', fontSize: 13, fontStyle: 'italic' },
  missingRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  missing: { color: '#888', fontSize: 13, fontStyle: 'italic' },
  missingAction: { color: GOLD, fontSize: 13, fontWeight: '600' },
  editActions: { flexDirection: 'row', justifyContent: 'space-between' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  actionText: { color: GOLD, fontSize: 14, fontWeight: '600' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancel: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#444' },
  cancelText: { color: '#aaa', fontSize: 15, fontWeight: '600' },
  save: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center', backgroundColor: GOLD },
  saveText: { color: '#1a1a2e', fontSize: 15, fontWeight: '700' },
});
