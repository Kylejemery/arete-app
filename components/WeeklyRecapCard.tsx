import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { ReadingTarget } from '@/lib/readingTarget';
import {
  comparisonLine, computeWeeklyRecap, earliestWeekStart, formatDuration, notesLine,
  recapHeadline, sameWeek, shiftWeeks, targetLine, weekStartOf,
  type RecapFinishedBook, type RecapNote, type RecapSession,
} from '@/lib/weeklyRecap';

// The week's reading, Monday to Sunday, on the Focus tab. The full card sits
// at the top of History and pages back through earlier weeks; on Sundays a
// short version also sits on the Timer tab and opens the full one. Every
// figure is computed from sessions, finished books and book notes, so it
// stays in step with the web Focus page (web/src/components/WeeklyRecapCard.tsx).

interface Props {
  sessions: RecapSession[];
  notes: RecapNote[];
  finished: RecapFinishedBook[];
  target: ReadingTarget | null;
  /** The short Sunday card; pressing it calls onOpen. */
  compact?: boolean;
  onOpen?: () => void;
}

const GOLD = '#c9a84c';

export default function WeeklyRecapCard({ sessions, notes, finished, target, compact, onOpen }: Props) {
  const [week, setWeek] = useState(() => weekStartOf(new Date()));

  const recap = useMemo(
    () => computeWeeklyRecap({ sessions, notes, finished, target, week }),
    [sessions, notes, finished, target, week],
  );
  const earliest = useMemo(() => earliestWeekStart(sessions, notes), [sessions, notes]);
  const canGoBack = earliest != null && week.getTime() > earliest.getTime();
  const canGoForward = !sameWeek(week, new Date());

  if (compact) {
    return (
      <TouchableOpacity
        style={[styles.card, styles.compact]}
        onPress={onOpen}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Your week in reading: ${recapHeadline(recap)}. Open the recap.`}
      >
        <Ionicons name="calendar-outline" size={22} color={GOLD} />
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>Your week in reading</Text>
          <Text style={styles.compactLine}>{recapHeadline(recap)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={GOLD} />
      </TouchableOpacity>
    );
  }

  const maxPages = Math.max(1, ...recap.days.map(d => d.pages));
  const compare = comparisonLine(recap);
  const targetText = targetLine(recap);
  const notesText = notesLine(recap);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={() => setWeek(w => shiftWeeks(w, -1))}
          disabled={!canGoBack}
          hitSlop={10}
          accessibilityLabel="Previous week"
        >
          <Ionicons name="chevron-back" size={20} color={canGoBack ? GOLD : '#333'} />
        </TouchableOpacity>
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={styles.kicker}>{recap.isCurrent ? 'This week' : 'Weekly recap'}</Text>
          <Text style={styles.weekLabel}>{recap.label}</Text>
        </View>
        <TouchableOpacity
          onPress={() => setWeek(w => shiftWeeks(w, 1))}
          disabled={!canGoForward}
          hitSlop={10}
          accessibilityLabel="Next week"
        >
          <Ionicons name="chevron-forward" size={20} color={canGoForward ? GOLD : '#333'} />
        </TouchableOpacity>
      </View>

      <View>
        <Text style={styles.headline}>{recapHeadline(recap)}</Text>
        {compare && <Text style={styles.muted}>{compare}</Text>}
      </View>

      {/* Pages per day, Monday first. A filled bar is a day the target was met. */}
      <View style={styles.bars} accessibilityLabel="Pages read each day this week">
        {recap.days.map(d => (
          <View key={d.key} style={styles.barCol}>
            <View style={styles.barTrack}>
              {d.pages > 0 && (
                <View
                  style={[
                    styles.bar,
                    { height: `${Math.max(8, Math.round((d.pages / maxPages) * 100))}%` },
                    d.met === false && styles.barUnmet,
                  ]}
                />
              )}
            </View>
            <Text style={[styles.dayLabel, d.isToday && styles.dayLabelToday]}>{d.label}</Text>
          </View>
        ))}
      </View>

      {targetText && (
        <View style={styles.iconRow}>
          <Ionicons
            name={recap.target && recap.target.streak > 0 ? 'flame' : 'flame-outline'}
            size={16}
            color={recap.target && recap.target.streak > 0 ? GOLD : '#555'}
          />
          <Text style={styles.body}>{targetText}</Text>
        </View>
      )}

      {recap.books.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Books</Text>
          {recap.books.map(b => (
            <View key={`${b.title}|${b.author ?? ''}`} style={styles.bookRow}>
              <Text style={styles.bookTitle} numberOfLines={1}>{b.title}</Text>
              <Text style={styles.bookStat}>
                {b.pages} pg · {formatDuration(b.seconds)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {recap.finished.length > 0 && (
        <View style={styles.iconRow}>
          <Ionicons name="checkmark-circle-outline" size={16} color={GOLD} />
          <Text style={styles.body}>
            Finished {recap.finished.map(b => b.title).join(', ')}
          </Text>
        </View>
      )}

      {notesText && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{notesText}</Text>
          {recap.notes.highlights.map((n, i) => (
            <View key={n.id ?? i} style={styles.noteRow}>
              <Text style={[styles.noteBody, n.kind === 'quote' && styles.noteQuote]} numberOfLines={3}>
                {n.kind === 'quote' ? `"${String(n.body).trim()}"` : String(n.body).trim()}
              </Text>
              <Text style={styles.noteSource} numberOfLines={1}>
                {n.book_title}{n.page ? `, p.${n.page}` : ''}
              </Text>
            </View>
          ))}
        </View>
      )}

      {!recap.hasActivity && (
        <Text style={styles.muted}>
          {recap.isCurrent
            ? 'Sessions and notes you save this week will show here.'
            : 'Nothing was saved that week.'}
        </Text>
      )}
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
  compact: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  compactLine: { color: '#e0e0e0', fontSize: 15, fontWeight: '600', marginTop: 2 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  kicker: {
    color: GOLD,
    fontSize: 11,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  weekLabel: { color: '#e0e0e0', fontSize: 14, marginTop: 2 },
  headline: { color: GOLD, fontSize: 18, fontWeight: 'bold' },
  muted: { color: '#888', fontSize: 13, marginTop: 2 },
  bars: { flexDirection: 'row', justifyContent: 'space-between', height: 84 },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barTrack: { flex: 1, width: 14, justifyContent: 'flex-end' },
  bar: { width: 14, borderRadius: 3, backgroundColor: GOLD },
  barUnmet: { backgroundColor: '#c9a84c55' },
  dayLabel: { color: '#555', fontSize: 11 },
  dayLabelToday: { color: GOLD, fontWeight: '600' },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { color: '#e0e0e0', fontSize: 13, flex: 1 },
  section: { borderTopWidth: 1, borderTopColor: '#c9a84c22', paddingTop: 10, gap: 8 },
  sectionLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  bookRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  bookTitle: { color: '#e0e0e0', fontSize: 14, flex: 1 },
  bookStat: { color: GOLD, fontSize: 13 },
  noteRow: { gap: 2 },
  noteBody: { color: '#e0e0e0', fontSize: 14 },
  noteQuote: { fontStyle: 'italic' },
  noteSource: { color: '#888', fontSize: 12 },
});
