import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import BookBoard from '@/components/BookBoard';
import PassageQuestionBlock from '@/components/PassageQuestionBlock';
import {
  ALL_BOOKS_KEY,
  boardCards,
  CARD_KIND_LABEL,
  getBoard,
  type BoardCard,
  type BoardGroup,
  type BoardItem,
  type CardKind,
} from '@/lib/bookBoard';
import { allNotesSheet, exportFileName } from '@/lib/bookExport';
import {
  deleteBookConnection,
  deleteBookNote,
  getAllBookConnections,
  getAllBookNotes,
  getMyBooks,
  NOTE_KINDS,
  updateBookNote,
  type BookConnection,
  type BookNote,
  type BookNoteKind,
  type BookRef,
} from '@/lib/bookNotes';
import { shareXlsx } from '@/lib/xlsx';
import { goBack } from '@/lib/navigation';

/**
 * All notes: every note card across every book, on one board, the reader's
 * whole commonplace book. The phone twin of the web's /focus/notes. Cards can
 * be filtered by book and by kind, moved and grouped like a book page's board
 * (places kept under ALL_BOOKS_KEY, apart from each book's own board, and the
 * same arrangement the web shows), edited, and exported to Excel through the
 * share sheet. New notes are added from a book's own page, which knows the book.
 *
 * The list view shows the same cards (same filters) as a reading list, book
 * by book: the book with the newest card first, and within a book its notes
 * then its connections, newest first, as a book page's own list does. The
 * choice of view is remembered.
 */

type KindFilter = 'all' | CardKind;
type NotesView = 'board' | 'list';

const VIEW_KEY = 'arete.allNotes.view';

const KIND_FILTERS: KindFilter[] = ['all', 'quote', 'idea', 'page', 'connection'];

interface BookOption {
  key: string;
  title: string;
  author: string | null;
}

export default function AllNotesScreen() {
  const router = useRouter();

  const [books, setBooks] = useState<BookRef[]>([]);
  const [notes, setNotes] = useState<BookNote[]>([]);
  const [connections, setConnections] = useState<BookConnection[]>([]);
  const [groups, setGroups] = useState<BoardGroup[]>([]);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [boardOk, setBoardOk] = useState(true);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [view, setView] = useState<NotesView>('board');
  useEffect(() => {
    AsyncStorage.getItem(VIEW_KEY)
      .then(v => { if (v === 'board' || v === 'list') setView(v); })
      .catch(() => {});
  }, []);
  const chooseView = (v: NotesView) => {
    setView(v);
    AsyncStorage.setItem(VIEW_KEY, v).catch(() => {});
  };

  const [bookFilter, setBookFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [pickBook, setPickBook] = useState(false);

  // Note editor: the note being edited, or null.
  const [editing, setEditing] = useState<BookNote | null>(null);
  const [draftKind, setDraftKind] = useState<BookNoteKind>('quote');
  const [draftBody, setDraftBody] = useState('');
  const [draftPage, setDraftPage] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [b, n, c, board] = await Promise.all([
      getMyBooks(),
      getAllBookNotes(),
      getAllBookConnections(),
      getBoard(ALL_BOOKS_KEY),
    ]);
    setBooks(b);
    setNotes(n);
    setConnections(c);
    setGroups(board.groups);
    setItems(board.items);
    setBoardOk(board.ok);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Every book that has a card, named as Focus names it where Focus still has
  // it, else as the note or connection recorded it.
  const bookOptions: BookOption[] = useMemo(() => {
    const byKey = new Map<string, BookOption>();
    for (const b of books) byKey.set(b.key, { key: b.key, title: b.title, author: b.author });
    const note = (key: string, title: string, author: string | null) => {
      if (!byKey.has(key)) byKey.set(key, { key, title, author });
    };
    for (const n of notes) note(n.book_key, n.book_title, n.book_author);
    for (const c of connections) {
      note(c.from_book_key, c.from_book_title, null);
      note(c.to_book_key, c.to_book_title, null);
    }
    const used = new Set<string>([
      ...notes.map(n => n.book_key),
      ...connections.flatMap(c => [c.from_book_key, c.to_book_key]),
    ]);
    return [...byKey.values()]
      .filter(b => used.has(b.key))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [books, notes, connections]);

  const bookByKey = useMemo(() => new Map(bookOptions.map(b => [b.key, b])), [bookOptions]);

  const inBook = useCallback((card: BoardCard, key: string) => {
    if (card.note) return card.note.book_key === key;
    if (card.connection) return card.connection.from_book_key === key || card.connection.to_book_key === key;
    return false;
  }, []);

  const visible = useCallback(
    (card: BoardCard) =>
      (bookFilter === 'all' || inBook(card, bookFilter)) && (kindFilter === 'all' || card.kind === kindFilter),
    [bookFilter, kindFilter, inBook],
  );

  const allCards = useMemo(() => boardCards(notes, connections), [notes, connections]);
  const inBookCards = bookFilter === 'all' ? allCards : allCards.filter(c => inBook(c, bookFilter));
  const kindCount = (k: KindFilter) => (k === 'all' ? inBookCards.length : inBookCards.filter(c => c.kind === k).length);
  const bookCount = (key: string) => allCards.filter(c => inBook(c, key)).length;
  const shownCount = allCards.filter(visible).length;

  // The list view: the cards in view, book by book. A connection sits under
  // the book it starts from, or under the chosen book when one is chosen.
  const sections = useMemo(() => {
    const byBook = new Map<string, { notes: BookNote[]; connections: BookConnection[]; newest: string }>();
    const add = (key: string, created: string) => {
      const s = byBook.get(key) ?? { notes: [], connections: [], newest: '' };
      if (created > s.newest) s.newest = created;
      byBook.set(key, s);
      return s;
    };
    for (const card of allCards) {
      if (!visible(card)) continue;
      if (card.note) add(card.note.book_key, card.created_at).notes.push(card.note);
      else if (card.connection) {
        const c = card.connection;
        const key = bookFilter !== 'all' && c.to_book_key === bookFilter ? bookFilter : c.from_book_key;
        add(key, card.created_at).connections.push(c);
      }
    }
    const newestFirst = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at);
    return [...byBook.entries()]
      .map(([key, s]) => ({ key, ...s, notes: s.notes.sort(newestFirst), connections: s.connections.sort(newestFirst) }))
      .sort((a, b) => b.newest.localeCompare(a.newest));
  }, [allCards, visible, bookFilter]);

  const titleOf = (key: string, fallback: string) => bookByKey.get(key)?.title ?? fallback;

  const openBook = (other: { key: string; title: string }) => {
    const ref = bookByKey.get(other.key);
    router.push({
      pathname: '/book/[key]',
      params: { key: other.key, title: ref?.title ?? other.title, author: ref?.author ?? '' },
    } as any);
  };

  // ── Editing ─────────────────────────────────────────────────────────────

  const openNote = (note: BookNote) => {
    setEditing(note);
    setDraftKind(note.kind);
    setDraftBody(note.body);
    setDraftPage(note.page != null ? String(note.page) : '');
  };

  const saveNote = async () => {
    if (!editing) return;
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
    const saved = await updateBookNote(editing.id, { kind: draftKind, body, page: pageNum }, editing);
    setSaving(false);
    if (!saved) {
      Alert.alert('Not saved', 'The note could not be saved. Try again in a moment.');
      return;
    }
    setNotes(prev => prev.map(n => (n.id === saved.id ? saved : n)));
    setEditing(null);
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
              setEditing(null);
            } else {
              Alert.alert('Not deleted', 'The note could not be deleted. Try again in a moment.');
            }
          },
        },
      ],
    );
  };

  const openFromEditor = () => {
    const note = editing;
    if (!note) return;
    setEditing(null);
    // iOS will not push a screen while a modal is dismissing.
    setTimeout(() => openBook({ key: note.book_key, title: note.book_title }), 350);
  };

  const openConnection = (c: BookConnection) => {
    const from = { key: c.from_book_key, title: bookByKey.get(c.from_book_key)?.title ?? c.from_book_title };
    const to = { key: c.to_book_key, title: bookByKey.get(c.to_book_key)?.title ?? c.to_book_title };
    Alert.alert(`${from.title} ↳ ${to.title}`, c.comment ?? undefined, [
      { text: `Open ${from.title}`, onPress: () => openBook(from) },
      { text: `Open ${to.title}`, onPress: () => openBook(to) },
      {
        text: 'Remove connection', style: 'destructive', onPress: () => {
          Alert.alert('Remove this connection?', `It will go from both ${from.title} and ${to.title}.`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove', style: 'destructive', onPress: async () => {
                if (await deleteBookConnection(c.id)) setConnections(prev => prev.filter(x => x.id !== c.id));
                else Alert.alert('Not removed', 'The connection could not be removed. Try again in a moment.');
              },
            },
          ]);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  // ── Export ──────────────────────────────────────────────────────────────

  const exportToExcel = async () => {
    const scope = bookFilter === 'all' ? 'All notes' : `${bookByKey.get(bookFilter)?.title ?? 'Book'} notes`;
    setExporting(true);
    try {
      const shared = await shareXlsx(
        exportFileName(scope),
        allNotesSheet({
          name: scope,
          cards: allCards.filter(visible),
          allCards,
          connections,
          items,
          groups,
          bookByKey,
        }),
      );
      if (!shared) Alert.alert('Export', 'This device cannot share files.');
    } catch (e) {
      console.error('all notes export error:', e);
      Alert.alert('Export', 'The spreadsheet could not be made. Try again in a moment.');
    } finally {
      setExporting(false);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────

  const bookLabel = bookFilter === 'all' ? 'All books' : bookByKey.get(bookFilter)?.title ?? 'Book';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => goBack()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={GOLD} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={exportToExcel}
          disabled={exporting || shownCount === 0}
          hitSlop={10}
          accessibilityLabel="Export the cards in view as an Excel sheet"
        >
          <Text style={[styles.exportText, (exporting || shownCount === 0) && { opacity: 0.4 }]}>
            {exporting ? 'EXPORTING' : 'EXPORT TO EXCEL'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        <Text style={styles.kicker}>COMMONPLACE BOOK</Text>
        <Text style={styles.title}>All notes</Text>
        {!loading && (
          <Text style={styles.count}>
            {allCards.length} {allCards.length === 1 ? 'card' : 'cards'} from {bookOptions.length}{' '}
            {bookOptions.length === 1 ? 'book' : 'books'}
          </Text>
        )}

        {loading ? (
          <ActivityIndicator color={GOLD} style={{ marginTop: 32 }} />
        ) : (
          <>
            <View style={styles.pickRowTop}>
              <TouchableOpacity style={styles.bookPicker} onPress={() => setPickBook(true)} accessibilityLabel="Show cards from">
                <Text style={styles.bookPickerText} numberOfLines={1}>{bookLabel}</Text>
                <Ionicons name="chevron-down" size={16} color={GOLD} />
              </TouchableOpacity>
              <View style={styles.segment}>
                {(['board', 'list'] as NotesView[]).map(v => (
                  <TouchableOpacity
                    key={v}
                    style={[styles.segmentBtn, view === v && styles.segmentBtnOn]}
                    onPress={() => chooseView(v)}
                    accessibilityState={{ selected: view === v }}
                  >
                    <Text style={[styles.segmentText, view === v && styles.segmentTextOn]}>
                      {v === 'board' ? 'BOARD' : 'LIST'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chips}>
              {KIND_FILTERS.map(k => (
                <TouchableOpacity
                  key={k}
                  style={[styles.chip, kindFilter === k && styles.chipOn]}
                  onPress={() => setKindFilter(k)}
                >
                  <Text style={[styles.chipText, kindFilter === k && styles.chipTextOn]}>
                    {k === 'all' ? 'All' : `${CARD_KIND_LABEL[k]}s`} · {kindCount(k)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {view === 'board' ? (
              <BookBoard
                bookKey={ALL_BOOKS_KEY}
                allBooks
                visible={visible}
                notes={notes}
                connections={connections}
                groups={groups}
                items={items}
                setGroups={setGroups}
                setItems={setItems}
                canSave={boardOk}
                onOpenNote={openNote}
                onOpenConnection={openConnection}
                onError={msg => Alert.alert('Board', msg)}
              />
            ) : (
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 32 }}>
                {sections.length === 0 ? (
                  <Text style={styles.empty}>
                    {allCards.length > 0
                      ? 'No cards match these filters.'
                      : 'No notes yet. Open a book from Focus and keep a quote, an idea or a page, and it shows up here.'}
                  </Text>
                ) : (
                  sections.map(sec => {
                    const ref = bookByKey.get(sec.key);
                    const title = ref?.title ?? sec.notes[0]?.book_title ?? sec.connections[0]?.from_book_title ?? 'Book';
                    const count = sec.notes.length + sec.connections.length;
                    return (
                      <View key={sec.key} style={styles.section}>
                        <TouchableOpacity
                          style={styles.sectionHead}
                          onPress={() => openBook({ key: sec.key, title })}
                          accessibilityLabel={`Open ${title}`}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.sectionTitle} numberOfLines={2}>{title}</Text>
                            <Text style={styles.sectionMeta} numberOfLines={1}>
                              {[ref?.author, `${count} ${count === 1 ? 'card' : 'cards'}`].filter(Boolean).join(' · ')}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={18} color={GOLD} />
                        </TouchableOpacity>

                        {sec.notes.map(note => {
                          const links = connections.filter(c => c.note_id === note.id);
                          return (
                            <TouchableOpacity
                              key={note.id}
                              style={styles.listCard}
                              onPress={() => openNote(note)}
                              activeOpacity={0.8}
                              accessibilityLabel={`Edit this ${CARD_KIND_LABEL[note.kind].toLowerCase()}`}
                            >
                              <View style={styles.listMeta}>
                                <Text style={styles.listKind}>{CARD_KIND_LABEL[note.kind].toUpperCase()}</Text>
                                {note.page != null ? <Text style={styles.listPage}>p. {note.page}</Text> : null}
                              </View>
                              {note.body ? (
                                note.kind === 'quote' ? (
                                  <>
                                    <View style={styles.quoteRule}>
                                      <Text style={styles.quoteText}>{note.body}</Text>
                                    </View>
                                    {note.question ? (
                                      <PassageQuestionBlock
                                        note={note}
                                        compact
                                        onUpdated={n => setNotes(prev => prev.map(x => (x.id === n.id ? n : x)))}
                                      />
                                    ) : null}
                                  </>
                                ) : (
                                  <Text style={styles.listBody}>{note.body}</Text>
                                )
                              ) : null}
                              {links.length > 0 && (
                                <View style={styles.listLinks}>
                                  {links.map(c => {
                                    const other = c.from_book_key === note.book_key
                                      ? { key: c.to_book_key, title: titleOf(c.to_book_key, c.to_book_title) }
                                      : { key: c.from_book_key, title: titleOf(c.from_book_key, c.from_book_title) };
                                    return (
                                      <TouchableOpacity key={c.id} style={styles.linkPill} onPress={() => openBook(other)}>
                                        <Ionicons name="git-branch-outline" size={12} color={GOLD} />
                                        <Text style={styles.linkPillText} numberOfLines={1}>{other.title}</Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </View>
                              )}
                            </TouchableOpacity>
                          );
                        })}

                        {sec.connections.map(c => (
                          <TouchableOpacity
                            key={c.id}
                            style={styles.listCard}
                            onPress={() => openConnection(c)}
                            activeOpacity={0.8}
                          >
                            <View style={styles.listMeta}>
                              <Text style={styles.listKind}>CONNECTION</Text>
                            </View>
                            <View style={styles.connTop}>
                              <Ionicons name="git-branch-outline" size={16} color={GOLD} />
                              <Text style={styles.connTitle} numberOfLines={2}>
                                {titleOf(c.from_book_key, c.from_book_title)} ↳ {titleOf(c.to_book_key, c.to_book_title)}
                              </Text>
                            </View>
                            {c.note ? (
                              <Text style={styles.connNote} numberOfLines={3}>
                                Your {CARD_KIND_LABEL[c.note.kind].toLowerCase()}
                                {c.note.page != null ? ` on p. ${c.note.page}` : ''}
                                {c.note.body ? `: ${c.note.body}` : ''}
                              </Text>
                            ) : null}
                            {c.comment ? <Text style={styles.connComment}>{c.comment}</Text> : null}
                          </TouchableOpacity>
                        ))}
                      </View>
                    );
                  })
                )}
              </ScrollView>
            )}
          </>
        )}
      </View>

      {/* Book filter */}
      <Modal visible={pickBook} transparent animationType="slide" onRequestClose={() => setPickBook(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '80%' }]}>
            <Text style={styles.modalTitle}>Show cards from</Text>
            <ScrollView style={{ maxHeight: 420 }}>
              {[{ key: 'all', title: 'All books', author: null as string | null }, ...bookOptions].map(b => (
                <TouchableOpacity
                  key={b.key}
                  style={styles.pickRow}
                  onPress={() => { setBookFilter(b.key); setPickBook(false); }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickTitle}>{b.title}</Text>
                    <Text style={styles.pickMeta}>
                      {[b.author, `${b.key === 'all' ? allCards.length : bookCount(b.key)} cards`].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {bookFilter === b.key ? <Ionicons name="checkmark" size={18} color={GOLD} /> : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setPickBook(false)}>
                <Text style={styles.modalCancelText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Note editor */}
      <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Edit note</Text>
              <Text style={styles.modalSubtitle} numberOfLines={1}>
                {editing ? bookByKey.get(editing.book_key)?.title ?? editing.book_title : ''}
              </Text>

              <View style={styles.kindRow}>
                {NOTE_KINDS.map(k => (
                  <TouchableOpacity
                    key={k.kind}
                    style={[styles.kindChip, draftKind === k.kind && styles.kindChipActive]}
                    onPress={() => setDraftKind(k.kind)}
                  >
                    <Ionicons name={k.icon as any} size={14} color={draftKind === k.kind ? '#1a1a2e' : GOLD} />
                    <Text style={[styles.kindText, draftKind === k.kind && styles.kindTextActive]}>{k.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={[styles.modalInput, styles.bodyInput, draftKind === 'quote' && styles.bodyInputQuote]}
                value={draftBody}
                onChangeText={setDraftBody}
                multiline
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
                  <TouchableOpacity style={styles.extraBtn} onPress={openFromEditor}>
                    <Ionicons name="book-outline" size={16} color={GOLD} />
                    <Text style={styles.extraText}>Open book</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.extraBtn} onPress={() => removeNote(editing)}>
                    <Ionicons name="trash-outline" size={16} color="#ff6b6b" />
                    <Text style={[styles.extraText, { color: '#ff6b6b' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.modalButtons}>
                <TouchableOpacity style={styles.modalCancel} onPress={() => setEditing(null)}>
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
  exportText: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  body: { flex: 1, paddingHorizontal: 16, paddingBottom: 12 },
  kicker: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 2, marginBottom: 6 },
  title: { color: '#fff', fontSize: 24, fontWeight: '700', lineHeight: 30 },
  count: { color: '#888', fontSize: 13, marginTop: 2 },
  pickRowTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  bookPicker: {
    flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  bookPickerText: { color: '#e6eef8', fontSize: 14, flexShrink: 1 },
  segment: {
    flexDirection: 'row', borderRadius: 14, overflow: 'hidden', marginLeft: 'auto',
    borderWidth: 1, borderColor: 'rgba(201,168,76,0.35)',
  },
  segmentBtn: { paddingHorizontal: 12, paddingVertical: 5 },
  segmentBtnOn: { backgroundColor: GOLD },
  segmentText: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  segmentTextOn: { color: '#1a1a2e' },
  empty: { color: '#888', fontStyle: 'italic', fontSize: 14, lineHeight: 21, textAlign: 'center', marginVertical: 16 },
  section: { marginBottom: 18 },
  sectionHead: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, marginBottom: 6,
    borderBottomWidth: 1, borderBottomColor: 'rgba(201,168,76,0.15)',
  },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  sectionMeta: { color: '#888', fontSize: 12, marginTop: 2 },
  listCard: {
    backgroundColor: '#16213e', borderRadius: 12, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: 'rgba(201,168,76,0.12)',
  },
  listMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  listKind: { color: GOLD, fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  listPage: { color: GOLD, fontSize: 13, fontWeight: '700' },
  quoteRule: { borderLeftWidth: 3, borderLeftColor: GOLD, paddingLeft: 12 },
  quoteText: { color: '#e0d5b5', fontStyle: 'italic', fontSize: 14, lineHeight: 22 },
  listBody: { color: '#e0e0e0', fontSize: 14, lineHeight: 21 },
  listLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  linkPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%',
    backgroundColor: 'rgba(201,168,76,0.1)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4,
  },
  linkPillText: { color: GOLD, fontSize: 12, flexShrink: 1 },
  connTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  connTitle: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  connNote: { color: '#e0d5b5', fontSize: 13, lineHeight: 19, marginTop: 8 },
  connComment: { color: '#aaa', fontSize: 13, lineHeight: 19, marginTop: 6, fontStyle: 'italic' },
  chipScroll: { flexGrow: 0, marginTop: 10, marginBottom: 10 },
  chips: { gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(201,168,76,0.08)' },
  chipOn: { backgroundColor: GOLD },
  chipText: { color: GOLD, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: '#1a1a2e' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 22, paddingBottom: 34,
  },
  modalTitle: { color: GOLD, fontSize: 18, fontWeight: '700', marginBottom: 6 },
  modalSubtitle: { color: '#888', fontSize: 13, marginBottom: 14 },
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
