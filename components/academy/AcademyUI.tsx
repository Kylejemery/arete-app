import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, type StyleProp, type TextStyle } from 'react-native';

import { TermSheet } from './TermSheet';

// Shared look for the native Academy screens (app/courses/*): the app's ink
// and gold, flat #16213e cards with gold hairlines, kickers in tracked gold
// capitals, quotes italic in warm off-white behind a 3px gold rule. See
// .claude/skills/arete-design/readme.md.

export const GOLD = '#c9a84c';
export const INK = '#1a1a2e';
export const CARD = '#16213e';
export const WARM = '#e0d5b5';
export const BODY = '#e0e0e0';
export const MUTED = '#888';

// "Mark as read" on an assigned reading: an empty gold-ringed box, ticked
// once the member has read it (hooks/useReadingCheckoffs.ts keeps the ticks).
export function ReadCheck({ checked, onToggle, disabled, label }: { checked: boolean; onToggle: () => void; disabled?: boolean; label: string }) {
  return (
    <TouchableOpacity
      onPress={onToggle}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !!disabled }}
      accessibilityLabel={`Mark as read: ${label}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', opacity: disabled ? 0.4 : 1 }}
    >
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={20} color={GOLD} />
      <Text style={{ color: checked ? GOLD : MUTED, fontSize: 13, fontWeight: '600' }}>{checked ? 'Read' : 'Mark as read'}</Text>
    </TouchableOpacity>
  );
}

// The Academy marks a lexicon term as {{id|shown text}}. The text shows in
// gold, and a tap opens its definition from the Lexicon (TermSheet).
const TERM = /\{\{([^|}]+)\|([^}]+)\}\}/g;

export function Prose({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const [open, setOpen] = useState<{ id: string; shown: string } | null>(null);
  const out: (string | { id: string; term: string; key: number })[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  TERM.lastIndex = 0;
  while ((m = TERM.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ id: m[1].trim(), term: m[2], key: m.index });
    last = TERM.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return (
    <>
      <Text style={[academy.body, style]}>
        {out.map((seg, i) =>
          typeof seg === 'string' ? seg : (
            <Text
              key={`t${seg.key}-${i}`}
              style={[academy.term, academy.termTappable]}
              onPress={() => setOpen({ id: seg.id, shown: seg.term })}
              accessibilityRole="button"
              accessibilityHint="Opens the definition"
              suppressHighlighting
            >
              {seg.term}
            </Text>
          )
        )}
      </Text>
      {open ? <TermSheet termId={open.id} shown={open.shown} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

export const academy = StyleSheet.create({
  screen: { flex: 1, backgroundColor: INK },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a3e',
  },
  headerButton: { padding: 6, minWidth: 34, alignItems: 'center' },
  headerTitle: { color: WARM, fontSize: 16, fontWeight: '700', letterSpacing: 0.5, flex: 1, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  waiting: { color: MUTED, fontSize: 14, fontStyle: 'italic', textAlign: 'center' },
  scroll: { padding: 18, paddingBottom: 48 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#c9a84c88',
    textTransform: 'uppercase',
    letterSpacing: 1.4,
    marginBottom: 10,
  },
  card: {
    backgroundColor: CARD,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#c9a84c21',
    padding: 16,
    marginBottom: 10,
    gap: 6,
  },
  cardEmphasis: { borderColor: '#c9a84c88' },
  cardMuted: { opacity: 0.75 },
  cardTitle: { color: '#fff', fontSize: 17, fontWeight: '700', lineHeight: 23 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  kicker: { fontSize: 11, fontWeight: '700', color: GOLD, textTransform: 'uppercase', letterSpacing: 1.2 },
  meta: { color: MUTED, fontSize: 12 },
  body: { color: BODY, fontSize: 16, lineHeight: 25 },
  term: { color: GOLD },
  termTappable: { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: '#c9a84c88' },
  link: { color: GOLD, fontSize: 14, fontWeight: '600' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#c9a84c55',
    backgroundColor: '#c9a84c14',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: { color: GOLD, fontSize: 10, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  notice: {
    borderLeftWidth: 3,
    borderLeftColor: GOLD,
    backgroundColor: '#c9a84c0d',
    padding: 14,
    borderRadius: 4,
    gap: 8,
    marginBottom: 12,
  },
  noticeText: { color: WARM, fontSize: 14, lineHeight: 21 },
  footerLink: { marginTop: 24, alignItems: 'center', paddingHorizontal: 12 },
  primaryButton: {
    backgroundColor: GOLD,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryButtonText: { color: INK, fontSize: 16, fontWeight: '700' },
  secondaryButton: {
    backgroundColor: '#c9a84c21',
    borderWidth: 1,
    borderColor: '#c9a84c88',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryButtonText: { color: GOLD, fontSize: 15, fontWeight: '700' },
});
