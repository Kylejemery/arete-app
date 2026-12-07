import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput,
  TouchableOpacity, View,
} from 'react-native';
import {
  DEFAULT_TARGET, MAX_TARGET, computeTargetProgress, parseTargetAmount,
  progressLabel, streakLabel, type ReadingTarget, type ReadingTargetUnit,
} from '@/lib/readingTarget';

// Today's reading on the Focus tab: time read (the line the old Today card
// showed), and when a daily target is set, progress toward it, the streak
// and the last seven days. Everything but the target itself is computed from
// the saved sessions, so it stays in step with the web Focus page.

interface Props {
  sessions: any[];
  target: ReadingTarget | null;
  /** "1h 12m today · 40 pg/hr", from the timer screen. */
  statLine: string;
  /** Saves the target (null clears it); resolves false when the save failed. */
  onSaveTarget: (target: ReadingTarget | null) => Promise<boolean>;
}

export default function ReadingTargetCard({ sessions, target, statLine, onSaveTarget }: Props) {
  const [editing, setEditing] = useState(false);
  const [unit, setUnit] = useState<ReadingTargetUnit>('pages');
  const [amountInput, setAmountInput] = useState('');
  const [saving, setSaving] = useState(false);

  const progress = useMemo(
    () => (target ? computeTargetProgress(sessions, target) : null),
    [sessions, target],
  );

  const openEditor = () => {
    const u = target?.unit ?? 'pages';
    setUnit(u);
    setAmountInput(String(target?.amount ?? DEFAULT_TARGET[u]));
    setEditing(true);
  };

  const pickUnit = (u: ReadingTargetUnit) => {
    setUnit(u);
    // Keep a typed number when it fits the new unit; otherwise suggest one.
    if (parseTargetAmount(amountInput, u) == null) setAmountInput(String(DEFAULT_TARGET[u]));
  };

  const save = async (next: ReadingTarget | null) => {
    setSaving(true);
    const ok = await onSaveTarget(next);
    setSaving(false);
    if (!ok) {
      Alert.alert('Not saved', 'The daily target could not be saved. Try again in a moment.');
      return;
    }
    setEditing(false);
  };

  const submit = () => {
    const amount = parseTargetAmount(amountInput, unit);
    if (amount == null) {
      Alert.alert('Invalid', `Enter a whole number from 1 to ${MAX_TARGET[unit]}.`);
      return;
    }
    save({ unit, amount });
  };

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Ionicons name="time-outline" size={22} color="#c9a84c" />
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Today's Reading Time</Text>
          <Text style={styles.time}>{statLine}</Text>
        </View>
        {!progress && (
          <TouchableOpacity onPress={openEditor} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.setLink}>Set a daily target</Text>
          </TouchableOpacity>
        )}
      </View>

      {progress && (
        <TouchableOpacity
          style={styles.targetBlock}
          onPress={openEditor}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Daily target, ${progressLabel(progress)}. Tap to change.`}
        >
          <View style={styles.targetHeader}>
            <Text style={styles.kicker}>Daily target</Text>
            <Text style={styles.progressText}>{progressLabel(progress)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(progress.fraction * 100)}%` }]} />
          </View>
          <View style={styles.streakRow}>
            <Ionicons
              name={progress.streak > 0 ? 'flame' : 'flame-outline'}
              size={16}
              color={progress.streak > 0 ? '#c9a84c' : '#555'}
            />
            <Text style={[styles.streakText, progress.metToday && styles.streakTextMet]}>
              {streakLabel(progress)}
            </Text>
          </View>
          <View style={styles.week}>
            {progress.week.map(day => (
              <View key={day.key} style={styles.dayCol}>
                <View
                  style={[
                    styles.dot,
                    day.met && styles.dotMet,
                    day.isToday && !day.met && styles.dotToday,
                  ]}
                />
                <Text style={[styles.dayLabel, day.isToday && styles.dayLabelToday]}>{day.label}</Text>
              </View>
            ))}
          </View>
        </TouchableOpacity>
      )}

      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Daily Target</Text>
              <Text style={styles.modalSubtitle}>
                How much to read each day. Each day you meet it adds to your streak.
              </Text>
              <View style={styles.unitRow}>
                {(['pages', 'minutes'] as const).map(u => (
                  <TouchableOpacity
                    key={u}
                    style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
                    onPress={() => pickUnit(u)}
                  >
                    <Text style={[styles.unitTxt, unit === u && styles.unitTxtActive]}>
                      {u === 'pages' ? 'Pages' : 'Minutes'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.modalFieldLabel}>{unit === 'pages' ? 'Pages per day' : 'Minutes per day'}</Text>
              <TextInput
                style={styles.modalInput}
                placeholder={String(DEFAULT_TARGET[unit])}
                placeholderTextColor="#888"
                keyboardType="number-pad"
                value={amountInput}
                onChangeText={setAmountInput}
                autoFocus
                onSubmitEditing={submit}
              />
              <View style={styles.modalButtons}>
                {target && (
                  <TouchableOpacity style={styles.modalRemove} onPress={() => save(null)} disabled={saving}>
                    <Text style={styles.modalRemoveText}>Remove</Text>
                  </TouchableOpacity>
                )}
                <View style={{ flex: 1 }} />
                <TouchableOpacity style={styles.modalCancel} onPress={() => setEditing(false)}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalSave, saving && { opacity: 0.5 }]} onPress={submit} disabled={saving}>
                  <Text style={styles.modalSaveText}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 15,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#c9a84c22',
    gap: 14,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { color: '#888', fontSize: 12 },
  time: { color: '#c9a84c', fontSize: 18, fontWeight: 'bold' },
  setLink: { color: '#c9a84c', fontSize: 13, fontWeight: '600' },
  targetBlock: {
    borderTopWidth: 1,
    borderTopColor: '#c9a84c22',
    paddingTop: 12,
    gap: 8,
  },
  targetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  kicker: {
    color: '#c9a84c',
    fontSize: 11,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  progressText: { color: '#e0e0e0', fontSize: 14, fontWeight: '600' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#c9a84c22', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#c9a84c' },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  streakText: { color: '#888', fontSize: 13 },
  streakTextMet: { color: '#c9a84c', fontWeight: '600' },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  dayCol: { alignItems: 'center', gap: 4, flex: 1 },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#c9a84c44',
  },
  dotMet: { backgroundColor: '#c9a84c', borderColor: '#c9a84c' },
  dotToday: { borderColor: '#c9a84c', borderWidth: 1.5 },
  dayLabel: { color: '#555', fontSize: 11 },
  dayLabelToday: { color: '#c9a84c', fontWeight: '600' },
  // Sheet, matching the timer tab's other modals.
  modalOverlay: { flex: 1, backgroundColor: '#000000aa', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#16213e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 25,
    gap: 15,
  },
  modalTitle: { color: '#c9a84c', fontSize: 20, fontWeight: 'bold' },
  modalSubtitle: { color: '#888', fontSize: 14 },
  unitRow: { flexDirection: 'row', gap: 10 },
  unitBtn: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c9a84c44',
  },
  unitBtnActive: { backgroundColor: '#c9a84c', borderColor: '#c9a84c' },
  unitTxt: { color: '#888', fontSize: 13, fontWeight: '600' },
  unitTxtActive: { color: '#1a1a2e' },
  modalFieldLabel: {
    color: '#c9a84c',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: -8,
  },
  modalInput: {
    backgroundColor: '#1a1a2e',
    borderRadius: 10,
    padding: 12,
    color: '#fff',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#c9a84c33',
  },
  modalButtons: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 5 },
  modalRemove: { paddingVertical: 12 },
  modalRemoveText: { color: '#ff4444', fontSize: 15 },
  modalCancel: { padding: 12, paddingHorizontal: 20 },
  modalCancelText: { color: '#888', fontSize: 15 },
  modalSave: { backgroundColor: '#c9a84c', borderRadius: 10, padding: 12, paddingHorizontal: 25 },
  modalSaveText: { color: '#1a1a2e', fontWeight: 'bold', fontSize: 15 },
});
