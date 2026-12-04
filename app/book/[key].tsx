import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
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
  addBookConnection,
  addBookNote,
  deleteBookConnection,
  deleteBookNote,
  getBookConnections,
  getBookNotes,
  getMyBooks,
  NOTE_KINDS,
  otherSide,
  updateBookNote,
  type BookConnection,
  type BookNote,
  type BookNoteKind,
  type BookRef,
} from '@/lib/bookNotes';

/**
 * A book's own page, reached from its card in Focus or Progress: the reader's
 * commonplace book for it. Quotes, ideas and pages to return to, each with an
 * optional page number, and connections to the reader's other books. A
 * connection is one row shown on both books' pages.
 */

type Filter = 'all' | BookNoteKind;

const KIND_LABEL: Record<BookNoteKind, string> = { quote: 'Quote', idea: 'Idea', page: 'Page' };

const BODY_PLACEHOLDER: Record<BookNoteKind, string> = {
  quote: 'The words, as the author wrote them',
  idea: 'What the book set you thinking',
  page: 'What is on this page worth coming back to',
};

export default function BookPage() {
  const router = useRouter();
  const params = useLocalSearchParams<{ key: string; title?: string; author?: string }>();
  const key = String(params.key ?? '');

  const [books, setBooks] = useState<BookRef[]>([]);
  const [notes, setNotes] = useState<BookNote[]>([]);
  const [connections, setConnections] = useState<BookConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');

  // Note editor
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<BookNote | null>(null);
  const [draftKind, setDraftKind] = useState<BookNoteKind>('quote');
  const [draftBody, setDraftBody] = useState('');
  const [draftPage, setDraftPage] = useState('');
  const [saving, setSaving] = useState(false);

  // Connection picker
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkNote, setLinkNote] = useState<BookNote | null>(null);
  const [linkComment, setLinkComment] = useState('');

  const thisBook: BookRef = useMemo(() => {
    const found = books.find(b => b.key === key);
    return found ?? {
      key,
      title: params.title ? String(params.title) : 'Untitled',
      author: params.author ? String(params.author) : null,
      status: 'reading',
    };
  }, [books, key, params.title, params.author]);

  const load = useCallback(async () => {
    if (!key) return;
    const [b, n, c] = await Promise.all([getMyBooks(), getBookNotes(key), getBookConnections(key)]);
    setBooks(b);
    setNotes(n);
    setConnections(c);
    setLoading(false);
  }, [key]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const shownNotes = filter === 'all' ? notes : notes.filter(n => n.kind === filter);
  const otherBooks = books.filter(b => b.key !== key);
  const booksByKey = useMemo(() => new Map(books.map(b => [b.key, b])), [books]);

  // ── Notes ────────────────────────────────────────────────────────────────

  const openNewNote = (kind: BookNoteKind = filter === 'all' ? 'quote' : filter) => {
    setEditing(null);
    setDraftKind(kind);
    setDraftBody('');
    setDraftPage('');
    setEditorOpen(true);
  };

  const openEditNote = (note: BookNote) => {
    setEditing(note);
    setDraftKind(note.kind);
    setDraftBody(note.body);
    setDraftPage(note.page != null ? String(note.page) : '');
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditing(null);
  };

  const saveNote = async () => {
    const body = draftBody.trim();
    const pageNum = draftPage.trim() === '' ? null : parseInt(draftPage, 10);
    if (pageNum != null && (Number.isNaN(pageNum) || pageNum < 0)) {
      Alert.alert('Page number', 'Enter a page number, or leave it blank.');
      return;
    }
    if (!body && !(draftKind === 'page' && pageNum != null)) {
      Alert.alert('Nothing to keep', draftKind === 'page'
        ? 'Add a page number or a few words about the page.'
        : 'Write the note first.');
      return;
    }
    setSaving(true);
    const fields = { kind: draftKind, body, page: pageNum };
    const saved = editing
      ? await updateBookNote(editing.id, fields)
      : await addBookNote(thisBook, fields);
    setSaving(false);
    if (!saved) {
      Alert.alert('Not saved', 'The note could not be saved. Try again in a moment.');
      return;
    }
    setNotes(prev => editing
      ? prev.map(n => (n.id === saved.id ? saved : n))
      : [saved, ...prev]);
    closeEditor();
  };

  const removeNote = (note: BookNote) => {
    const linked = connections.filter(c => c.note_id === note.id).length;
    Alert.alert(
      'Delete this note?',
      linked > 0
        ? `Its ${linked === 1 ? 'connection' : `${linked} connections`} to other books will go with it.`
        : 'This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive', onPress: async () => {
            if (await deleteBookNote(note.id)) {
              setNotes(prev => prev.filter(n => n.id !== note.id));
              setConnections(prev => prev.filter(c => c.note_id !== note.id));
              closeEditor();
            } else {
              Alert.alert('Not deleted', 'The note could not be deleted. Try again in a moment.');
            }
          },
        },
      ],
    );
  };

  // ── Connections ─────────────────────────────────────────────────────────

  const openLink = (note: BookNote | null) => {
    setLinkNote(note);
    setLinkComment('');
    if (editorOpen) {
      // iOS will not present a second modal while the first is dismissing.
      setEditorOpen(false);
      setTimeout(() => setLinkOpen(true), 350);
    } else {
      setLinkOpen(true);
    }
  };

  const connectTo = async (target: BookRef) => {
    const ok = await addBookConnection({
      from: { key: thisBook.key, title: thisBook.title },
      to: { key: target.key, title: target.title },
      noteId: linkNote?.id ?? null,
      comment: linkComment,
    });
    if (!ok) {
      Alert.alert('Not connected', 'The connection could not be saved. Try again in a moment.');
      return;
    }
    setLinkOpen(false);
    setLinkNote(null);
    setConnections(await getBookConnections(key));
  };

  const removeConnection = (c: BookConnection) => {
    const other = otherSide(c, key);
    Alert.alert('Remove this connection?', `It will go from both this book and ${other.title}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive', onPress: async () => {
          if (await deleteBookConnection(c.id)) {
            setConnections(prev => prev.filter(x => x.id !== c.id));
          }
        },
      },
    ]);
  };

  const openBook = (other: { key: string; title: string }) => {
    const ref = booksByKey.get(other.key);
    router.push({
      pathname: '/book/[key]',
      params: { key: other.key, title: ref?.title ?? other.title, author: ref?.author ?? '' },
    } as any);
  };

  const connectionsForNote = (noteId: string) => connections.filter(c => c.note_id === noteId);

  // ── Render ──────────────────────────────────────────────────────────────

  const counts = {
    all: notes.length,
    quote: notes.filter(n => n.kind === 'quote').length,
    idea: notes.filter(n => n.kind === 'idea').length,
    page: notes.filter(n => n.kind === 'page').length,
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color="#c9a84c" />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => openNewNote()} hitSlop={12} accessibilityLabel="Add a note">
          <Ionicons name="add-circle-outline" size={26} color="#c9a84c" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.kicker}>{thisBook.status === 'finished' ? 'FINISHED' : 'READING'}</Text>
        <Text style={styles.title}>{thisBook.title}</Text>
        {thisBook.author ? <Text style={styles.author}>{thisBook.author}</Text> : null}

        <View style={styles.addRow}>
          {NOTE_KINDS.map(k => (
            <TouchableOpacity key={k.kind} style={styles.addChip} onPress={() => openNewNote(k.kind)}>
              <Ionicons name={k.icon as any} size={16} color="#c9a84c" />
              <Text style={styles.addChipText}>{k.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color="#c9a84c" style={{ marginTop: 32 }} />
        ) : (
          <>
            {/* Notes */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionKicker}>MARGINALIA</Text>
            </View>
            {notes.length > 0 && (
              <View style={styles.filterRow}>
                {(['all', 'quote', 'idea', 'page'] as Filter[]).map(f => (
                  <TouchableOpacity
                    key={f}
                    style={[styles.filterChip, filter === f && styles.filterChipActive]}
                    onPress={() => setFilter(f)}
                  >
                    <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                      {f === 'all' ? 'All' : `${KIND_LABEL[f]}s`} · {counts[f]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {shownNotes.length === 0 ? (
              <Text style={styles.empty}>
                {notes.length === 0
                  ? 'Nothing kept from this book yet. A quote, an idea, a page to return to.'
                  : `No ${KIND_LABEL[filter as BookNoteKind].toLowerCase()}s yet.`}
              </Text>
            ) : (
              shownNotes.map(note => {
                const links = connectionsForNote(note.id);
                return (
                  <TouchableOpacity
                    key={note.id}
                    style={styles.noteCard}
                    onPress={() => openEditNote(note)}
                    activeOpacity={0.8}
                    accessibilityLabel={`Edit this ${KIND_LABEL[note.kind].toLowerCase()}`}
                  >
                    <View style={styles.noteMeta}>
                      <Text style={styles.noteKind}>{KIND_LABEL[note.kind].toUpperCase()}</Text>
                      {note.page != null ? <Text style={styles.notePage}>p. {note.page}</Text> : null}
                    </View>
                    {note.body ? (
                      note.kind === 'quote' ? (
                        <View style={styles.quoteRule}>
                          <Text style={styles.quoteText}>{note.body}</Text>
                        </View>
                      ) : (
                        <Text style={styles.noteBody}>{note.body}</Text>
                      )
                    ) : null}
                    {links.length > 0 && (
                      <View style={styles.noteLinks}>
                        {links.map(c => {
                          const other = otherSide(c, key);
                          return (
                            <TouchableOpacity key={c.id} style={styles.linkPill} onPress={() => openBook(other)}>
                              <Ionicons name="git-branch-outline" size={12} color="#c9a84c" />
                              <Text style={styles.linkPillText} numberOfLines={1}>{other.title}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })
            )}

            {/* Connections */}
            <View style={[styles.sectionHeader, { marginTop: 28 }]}>
              <Text style={styles.sectionKicker}>CONNECTIONS</Text>
              <TouchableOpacity onPress={() => openLink(null)} hitSlop={10} accessibilityLabel="Connect to another book">
                <Ionicons name="add" size={20} color="#c9a84c" />
              </TouchableOpacity>
            </View>
            {connections.length === 0 ? (
              <Text style={styles.empty}>
                No connections yet. Link this book, or one of its notes, to another book you keep.
              </Text>
            ) : (
              connections.map(c => {
                const other = otherSide(c, key);
                const fromHere = c.from_book_key === key;
                return (
                  <TouchableOpacity key={c.id} style={styles.connCard} onPress={() => openBook(other)} activeOpacity={0.8}>
                    <View style={styles.connTop}>
                      <Ionicons name="git-branch-outline" size={16} color="#c9a84c" />
                      <Text style={styles.connTitle} numberOfLines={2}>{other.title}</Text>
                      <TouchableOpacity onPress={() => removeConnection(c)} hitSlop={10} accessibilityLabel="Remove connection">
                        <Ionicons name="close" size={18} color="#888" />
                      </TouchableOpacity>
                    </View>
                    {c.note ? (
                      <Text style={styles.connNote} numberOfLines={3}>
                        {fromHere ? 'From your ' : `From ${other.title}, your `}
                        {KIND_LABEL[c.note.kind].toLowerCase()}
                        {c.note.page != null ? ` on p. ${c.note.page}` : ''}
                        {c.note.body ? `: ${c.note.body}` : ''}
                      </Text>
                    ) : null}
                    {c.comment ? <Text style={styles.connComment}>{c.comment}</Text> : null}
                  </TouchableOpacity>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Note editor */}
      <Modal visible={editorOpen} transparent animationType="slide" onRequestClose={closeEditor}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>{editing ? 'Edit note' : 'New note'}</Text>
              <Text style={styles.modalSubtitle} numberOfLines={1}>{thisBook.title}</Text>

              <View style={styles.kindRow}>
                {NOTE_KINDS.map(k => (
                  <TouchableOpacity
                    key={k.kind}
                    style={[styles.kindChip, draftKind === k.kind && styles.kindChipActive]}
                    onPress={() => setDraftKind(k.kind)}
                  >
                    <Ionicons name={k.icon as any} size={14} color={draftKind === k.kind ? '#1a1a2e' : '#c9a84c'} />
                    <Text style={[styles.kindText, draftKind === k.kind && styles.kindTextActive]}>{k.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={[styles.modalInput, styles.bodyInput, draftKind === 'quote' && styles.bodyInputQuote]}
                placeholder={BODY_PLACEHOLDER[draftKind]}
                placeholderTextColor="#888"
                value={draftBody}
                onChangeText={setDraftBody}
                multiline
                autoFocus={!editing}
                textAlignVertical="top"
              />
              <TextInput
                style={styles.modalInput}
                placeholder={draftKind === 'page' ? 'Page number' : 'Page number (optional)'}
                placeholderTextColor="#888"
                keyboardType="number-pad"
                value={draftPage}
                onChangeText={setDraftPage}
              />

              {editing && (
                <View style={styles.editorExtras}>
                  <TouchableOpacity style={styles.extraBtn} onPress={() => openLink(editing)}>
                    <Ionicons name="git-branch-outline" size={16} color="#c9a84c" />
                    <Text style={styles.extraText}>Connect to a book</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.extraBtn} onPress={() => removeNote(editing)}>
                    <Ionicons name="trash-outline" size={16} color="#ff6b6b" />
                    <Text style={[styles.extraText, { color: '#ff6b6b' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.modalButtons}>
                <TouchableOpacity style={styles.modalCancel} onPress={closeEditor}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalSave} onPress={saveNote} disabled={saving}>
                  <Text style={styles.modalSaveText}>{saving ? 'Saving' : 'Save'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Connection picker */}
      <Modal visible={linkOpen} transparent animationType="slide" onRequestClose={() => setLinkOpen(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { maxHeight: '80%' }]}>
              <Text style={styles.modalTitle}>Connect to a book</Text>
              {linkNote ? (
                <Text style={styles.modalSubtitle} numberOfLines={2}>
                  Your {KIND_LABEL[linkNote.kind].toLowerCase()}
                  {linkNote.page != null ? ` on p. ${linkNote.page}` : ''}
                  {linkNote.body ? `: ${linkNote.body}` : ''}
                </Text>
              ) : (
                <Text style={styles.modalSubtitle} numberOfLines={1}>{thisBook.title}</Text>
              )}
              <TextInput
                style={styles.modalInput}
                placeholder="How they connect (optional)"
                placeholderTextColor="#888"
                value={linkComment}
                onChangeText={setLinkComment}
              />
              {otherBooks.length === 0 ? (
                <Text style={styles.empty}>Add another book in Focus and it will appear here.</Text>
              ) : (
                <ScrollView style={{ maxHeight: 320 }}>
                  {otherBooks.map(b => (
                    <TouchableOpacity key={b.key} style={styles.pickRow} onPress={() => connectTo(b)}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickTitle}>{b.title}</Text>
                        <Text style={styles.pickMeta}>
                          {[b.author, b.status === 'finished' ? 'Finished' : 'Reading'].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#c9a84c" />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
              <View style={styles.modalButtons}>
                <TouchableOpacity style={styles.modalCancel} onPress={() => { setLinkOpen(false); setLinkNote(null); }}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const GOLD = '#c9a84c';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a2e' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 48 },
  kicker: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 2, marginBottom: 6 },
  title: { color: '#fff', fontSize: 26, fontWeight: '700', lineHeight: 32 },
  author: { color: '#888', fontSize: 15, marginTop: 4 },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 18, marginBottom: 8 },
  addChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: 'rgba(201,168,76,0.35)', borderRadius: 16,
    paddingHorizontal: 12, paddingVertical: 7,
  },
  addChipText: { color: GOLD, fontSize: 13, fontWeight: '600' },
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 20, marginBottom: 10,
  },
  sectionKicker: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  filterChip: {
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
    backgroundColor: 'rgba(201,168,76,0.08)',
  },
  filterChipActive: { backgroundColor: GOLD },
  filterText: { color: GOLD, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: '#1a1a2e' },
  empty: { color: '#888', fontStyle: 'italic', fontSize: 14, lineHeight: 21, textAlign: 'center', marginVertical: 16 },
  noteCard: {
    backgroundColor: '#16213e', borderRadius: 12, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: 'rgba(201,168,76,0.12)',
  },
  noteMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  noteKind: { color: GOLD, fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  notePage: { color: GOLD, fontSize: 13, fontWeight: '700' },
  quoteRule: { borderLeftWidth: 3, borderLeftColor: GOLD, paddingLeft: 12 },
  quoteText: { color: '#e0d5b5', fontStyle: 'italic', fontSize: 14, lineHeight: 22 },
  noteBody: { color: '#e0e0e0', fontSize: 14, lineHeight: 21 },
  noteLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  linkPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%',
    backgroundColor: 'rgba(201,168,76,0.1)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4,
  },
  linkPillText: { color: GOLD, fontSize: 12, flexShrink: 1 },
  connCard: {
    backgroundColor: '#16213e', borderRadius: 12, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: 'rgba(201,168,76,0.12)',
  },
  connTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  connTitle: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  connNote: { color: '#e0d5b5', fontSize: 13, lineHeight: 19, marginTop: 8 },
  connComment: { color: '#aaa', fontSize: 13, lineHeight: 19, marginTop: 6, fontStyle: 'italic' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 22, paddingBottom: 34,
  },
  modalTitle: { color: GOLD, fontSize: 18, fontWeight: '700' },
  modalSubtitle: { color: '#888', fontSize: 13, marginTop: 4, marginBottom: 14 },
  kindRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kindChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderWidth: 1, borderColor: GOLD, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6,
  },
  kindChipActive: { backgroundColor: GOLD },
  kindText: { color: GOLD, fontSize: 13, fontWeight: '600' },
  kindTextActive: { color: '#1a1a2e' },
  modalInput: {
    backgroundColor: '#1a1a2e', color: '#fff', borderRadius: 10, padding: 12,
    fontSize: 15, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(201,168,76,0.2)',
  },
  bodyInput: { minHeight: 110 },
  bodyInputQuote: { fontStyle: 'italic', color: '#e0d5b5' },
  editorExtras: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2, marginBottom: 6 },
  extraBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  extraText: { color: GOLD, fontSize: 14, fontWeight: '600' },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 10 },
  modalCancel: {
    flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center',
    borderWidth: 1, borderColor: '#444',
  },
  modalCancelText: { color: '#aaa', fontSize: 15, fontWeight: '600' },
  modalSave: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: GOLD },
  modalSaveText: { color: '#1a1a2e', fontSize: 15, fontWeight: '700' },
  pickRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: 'rgba(201,168,76,0.1)',
  },
  pickTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  pickMeta: { color: '#888', fontSize: 12, marginTop: 2 },
});
