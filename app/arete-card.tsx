import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  useWindowDimensions,
} from 'react-native';
import AreteCardShareModal from '@/components/AreteCardShareModal';
import { supabase } from '@/lib/supabase';
import {
  ARETE_LETTERS,
  CARD_SIZE,
  CENTER,
  DEFAULT_CENTER_TEXT,
  MAX_GOAL_LENGTH,
  blankSquare,
  cardProgress,
  defaultCardYear,
  getCard,
  isMarked,
  saveSquare,
  squareLabel,
  type CardSquare,
} from '@/lib/areteCard';

/**
 * The Arete card: a year's goals on a 5 by 5 card with A R E T E across the
 * top, opened from the Goals tab. Tap a square to write a goal or mark it
 * done. The center starts free ("Live according to nature"); it can be
 * rewritten, or made a 25th goal. A full row, column or diagonal is an
 * "Arete!", and the whole card is the year's big win. The web twin is
 * /goals/card.
 */

const GOLD = '#c9a84c';
const BG = '#1a1a2e';
const GAP = 6;

export default function AreteCardScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ year?: string }>();
  const { width } = useWindowDimensions();

  const [year, setYear] = useState<number>(() => {
    const y = Number(params.year);
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : defaultCardYear();
  });
  const [userId, setUserId] = useState<string | null>(null);
  const [squares, setSquares] = useState<CardSquare[]>(() =>
    Array.from({ length: CARD_SIZE * CARD_SIZE }, (_, i) => blankSquare(i)),
  );
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CardSquare | null>(null);
  const [draft, setDraft] = useState('');
  const [draftFree, setDraftFree] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cheer, setCheer] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const cheerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (y: number) => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      setSquares(await getCard(user.id, y));
    } catch (e) {
      console.error('arete card load error:', e);
      Alert.alert('Could not load your card', 'Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(year); }, [year, load]);
  useEffect(() => () => { if (cheerTimer.current) clearTimeout(cheerTimer.current); }, []);

  const progress = useMemo(() => cardProgress(squares), [squares]);

  const showCheer = (text: string) => {
    setCheer(text);
    if (cheerTimer.current) clearTimeout(cheerTimer.current);
    cheerTimer.current = setTimeout(() => setCheer(null), 3500);
  };

  // Save one square, optimistically, and cheer when it finishes a line or the card.
  const commit = async (next: CardSquare) => {
    if (!userId) return;
    const before = cardProgress(squares);
    const nextSquares = squares.map(s => (s.position === next.position ? next : s));
    const after = cardProgress(nextSquares);
    const prev = squares;
    setSquares(nextSquares);
    if (after.full && !before.full) showCheer('Full card. A whole year of arete.');
    else if (after.lines.length > before.lines.length) showCheer('Arete!');
    try {
      await saveSquare(userId, year, next);
    } catch (e) {
      console.error('arete card save error:', e);
      setSquares(prev);
      Alert.alert('Could not save', 'That change did not save. Try again.');
    }
  };

  const openSquare = (s: CardSquare) => {
    setEditing(s);
    setDraft(s.body);
    setDraftFree(s.is_free);
  };

  const closeEditor = () => {
    setEditing(null);
    setDraft('');
  };

  const saveEditor = async (markDone?: boolean) => {
    if (!editing) return;
    const body = draft.trim();
    const isFree = editing.position === CENTER && draftFree;
    let completed_at = editing.completed_at;
    if (isFree) completed_at = null;
    else if (markDone === true) completed_at = completed_at ?? new Date().toISOString();
    else if (markDone === false) completed_at = null;
    if (!body) completed_at = null;
    const next: CardSquare = {
      position: editing.position,
      body: isFree && !body ? DEFAULT_CENTER_TEXT : body,
      is_free: isFree,
      completed_at,
    };
    setSaving(true);
    closeEditor();
    await commit(next);
    setSaving(false);
  };

  const cellSize = Math.floor((Math.min(width, 520) - 32 - GAP * (CARD_SIZE - 1)) / CARD_SIZE);

  const editingIsCenter = editing?.position === CENTER;
  const editingDone = !!editing?.completed_at;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={GOLD} />
        </TouchableOpacity>
        <View style={styles.yearRow}>
          <TouchableOpacity onPress={() => setYear(y => y - 1)} hitSlop={10} accessibilityLabel="Previous year">
            <Ionicons name="chevron-back" size={18} color="#888" />
          </TouchableOpacity>
          <Text style={styles.yearText}>{year}</Text>
          <TouchableOpacity onPress={() => setYear(y => y + 1)} hitSlop={10} accessibilityLabel="Next year">
            <Ionicons name="chevron-forward" size={18} color="#888" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSharing(true)}
            disabled={loading}
            hitSlop={10}
            accessibilityLabel="Share your card as an image"
            style={[styles.shareBtn, loading && { opacity: 0.4 }]}
          >
            <Ionicons name="share-outline" size={18} color={GOLD} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>{year} · THE ARETE CARD</Text>
        <Text style={styles.title}>A year of excellence</Text>
        <Text style={styles.lede}>
          Write a goal in each square and mark it when it is done. Five in a row, a column or a
          diagonal is an Arete. Fill the whole card for the year.
        </Text>

        {!loading && (
          <View style={styles.stats}>
            <Text style={styles.statText}>
              {progress.done} of {progress.goals} done
            </Text>
            <Text style={styles.statDot}>·</Text>
            <Text style={[styles.statText, progress.lines.length > 0 && { color: GOLD }]}>
              {progress.lines.length} {progress.lines.length === 1 ? 'Arete' : 'Aretes'}
            </Text>
            {progress.written < progress.goals && (
              <>
                <Text style={styles.statDot}>·</Text>
                <Text style={styles.statText}>{progress.goals - progress.written} to write</Text>
              </>
            )}
          </View>
        )}

        {cheer && (
          <View style={styles.cheer}>
            <Text style={styles.cheerText}>{cheer}</Text>
          </View>
        )}
        {!cheer && progress.full && (
          <View style={styles.cheer}>
            <Text style={styles.cheerText}>Full card. A whole year of arete.</Text>
          </View>
        )}

        <View style={[styles.card, { width: cellSize * CARD_SIZE + GAP * (CARD_SIZE - 1) }]}>
          <View style={styles.letterRow}>
            {ARETE_LETTERS.map((l, i) => (
              <Text key={i} style={[styles.letter, { width: cellSize }]}>{l}</Text>
            ))}
          </View>

          {loading ? (
            <View style={[styles.loadingBox, { height: cellSize * CARD_SIZE }]}>
              <ActivityIndicator color={GOLD} />
            </View>
          ) : (
            Array.from({ length: CARD_SIZE }, (_, r) => (
              <View key={r} style={styles.gridRow}>
                {squares.slice(r * CARD_SIZE, r * CARD_SIZE + CARD_SIZE).map(s => {
                  const marked = isMarked(s);
                  const lined = progress.inLine.has(s.position);
                  const empty = !s.body.trim();
                  return (
                    <TouchableOpacity
                      key={s.position}
                      activeOpacity={0.8}
                      onPress={() => openSquare(s)}
                      accessibilityLabel={`${squareLabel(s.position)}: ${empty ? 'empty' : s.body}${s.is_free ? ', free square' : marked ? ', done' : ''}`}
                      style={[
                        styles.cell,
                        { width: cellSize, height: cellSize },
                        s.is_free && styles.cellFree,
                        marked && !s.is_free && styles.cellDone,
                        lined && styles.cellLined,
                      ]}
                    >
                      {s.is_free && <Text style={styles.freeTag}>FREE</Text>}
                      {empty ? (
                        <Ionicons name="add" size={16} color="rgba(201,168,76,0.35)" />
                      ) : (
                        <Text
                          style={[styles.cellText, marked && !s.is_free && styles.cellTextDone]}
                          numberOfLines={s.is_free ? 3 : 4}
                        >
                          {s.body}
                        </Text>
                      )}
                      {marked && !s.is_free && (
                        <Ionicons name="checkmark-circle" size={14} color={BG} style={styles.check} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))
          )}
        </View>

        <Text style={styles.hint}>Tap a square to write a goal or mark it done.</Text>
      </ScrollView>

      <AreteCardShareModal
        visible={sharing}
        onClose={() => setSharing(false)}
        squares={squares}
        year={year}
      />

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={closeEditor}>
        <KeyboardAvoidingView
          style={styles.modalWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modal}>
            <Text style={styles.modalKicker}>
              {editing ? squareLabel(editing.position) : ''}{editingIsCenter ? ' · CENTER' : ''}
            </Text>

            {editingIsCenter && (
              <View style={styles.segment}>
                {[
                  { free: true, label: 'FREE SQUARE' },
                  { free: false, label: 'A 25TH GOAL' },
                ].map(opt => (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.segmentBtn, draftFree === opt.free && styles.segmentBtnOn]}
                    onPress={() => setDraftFree(opt.free)}
                  >
                    <Text style={[styles.segmentText, draftFree === opt.free && styles.segmentTextOn]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              placeholder={editingIsCenter && draftFree ? DEFAULT_CENTER_TEXT : 'A goal for the year'}
              placeholderTextColor="#555"
              multiline
              maxLength={MAX_GOAL_LENGTH}
              autoFocus={!editing?.body}
            />
            {editingIsCenter && draftFree && (
              <Text style={styles.modalNote}>The free square counts as marked from the start.</Text>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity onPress={closeEditor} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <View style={{ flex: 1 }} />
              <TouchableOpacity
                onPress={() => saveEditor()}
                disabled={saving}
                style={styles.saveBtn}
              >
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
              {!(editingIsCenter && draftFree) && (
                <TouchableOpacity
                  onPress={() => saveEditor(!editingDone)}
                  disabled={saving || !draft.trim()}
                  style={[styles.doneBtn, !draft.trim() && { opacity: 0.4 }]}
                >
                  <Ionicons
                    name={editingDone ? 'arrow-undo-outline' : 'checkmark'}
                    size={16}
                    color={BG}
                  />
                  <Text style={styles.doneText}>{editingDone ? 'Not done' : 'Done'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  yearRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareBtn: { marginLeft: 8 },
  yearText: { color: '#e6eef8', fontSize: 15, fontWeight: '700', letterSpacing: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 40 },
  kicker: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 2, marginBottom: 6 },
  title: { color: '#fff', fontSize: 24, fontWeight: '700', lineHeight: 30 },
  lede: { color: '#9aa0a6', fontSize: 14, lineHeight: 20, marginTop: 6 },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, flexWrap: 'wrap' },
  statText: { color: '#bbb', fontSize: 13, fontWeight: '600' },
  statDot: { color: '#555', fontSize: 13 },
  cheer: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(201,168,76,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(201,168,76,0.5)',
    alignItems: 'center',
  },
  cheerText: { color: GOLD, fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  card: { alignSelf: 'center', marginTop: 18 },
  letterRow: { flexDirection: 'row', gap: GAP, marginBottom: 8 },
  letter: {
    color: GOLD,
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  gridRow: { flexDirection: 'row', gap: GAP, marginBottom: GAP },
  loadingBox: { alignItems: 'center', justifyContent: 'center' },
  cell: {
    backgroundColor: '#16213e',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(201,168,76,0.15)',
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellFree: {
    backgroundColor: 'rgba(201,168,76,0.12)',
    borderColor: 'rgba(201,168,76,0.55)',
  },
  cellDone: { backgroundColor: GOLD, borderColor: GOLD },
  cellLined: { borderColor: '#f3d98b', borderWidth: 2 },
  cellText: { color: '#e6eef8', fontSize: 10, lineHeight: 12, textAlign: 'center' },
  cellTextDone: { color: BG, fontWeight: '600' },
  freeTag: { color: GOLD, fontSize: 8, fontWeight: '800', letterSpacing: 1, marginBottom: 2 },
  check: { position: 'absolute', top: 3, right: 3 },
  hint: { color: '#666', fontSize: 12, textAlign: 'center', marginTop: 10 },
  modalWrap: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modal: {
    backgroundColor: '#16213e',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(201,168,76,0.25)',
  },
  modalKicker: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 2, marginBottom: 10 },
  segment: {
    flexDirection: 'row',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(201,168,76,0.35)',
    marginBottom: 12,
    alignSelf: 'flex-start',
  },
  segmentBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  segmentBtnOn: { backgroundColor: GOLD },
  segmentText: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  segmentTextOn: { color: BG },
  input: {
    minHeight: 90,
    color: '#fff',
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
  },
  modalNote: { color: '#888', fontSize: 12, marginTop: 8 },
  modalActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 6 },
  cancelText: { color: '#888', fontSize: 14 },
  saveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(201,168,76,0.5)',
  },
  saveText: { color: GOLD, fontSize: 14, fontWeight: '700' },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: GOLD,
  },
  doneText: { color: BG, fontSize: 14, fontWeight: '700' },
});
