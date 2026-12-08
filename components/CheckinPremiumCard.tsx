import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAgeStatus } from '../hooks/useAgeStatus';
import { logEvent } from '@/lib/events';
import { paywallRoute } from '@/lib/paywall';
import { CHECKIN_CARD_COPY, CHECKIN_CARD_SNOOZE_DAYS, type CheckinKind } from '@/lib/paywallCopy';
import { useSubscription } from '@/lib/useSubscription';

// A quiet Premium card under the Cabinet's check-in reply, for free members.
// The check-in is what free members use most, and it was the one place they
// never met Premium, so most of them never saw the paywall at all.
//
// It never shows to teens (Run B, Part B5), to paid tiers, or while either
// is still loading, so nobody sees it flash. "Not now" snoozes it for
// CHECKIN_CARD_SNOOZE_DAYS on this device. checkin_upsell_shown is logged
// once a day per check-in kind, so the funnel counts people, not re-renders.

const SNOOZE_KEY = 'arete:checkin_premium_card_snoozed_until';
const shownKey = (kind: CheckinKind) => `arete:checkin_premium_card_shown:${kind}`;

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CheckinPremiumCard({ kind }: { kind: CheckinKind }) {
  const router = useRouter();
  const { tier, isLoading } = useSubscription();
  const { status, isTeen } = useAgeStatus();
  const [snoozeChecked, setSnoozeChecked] = useState(false);
  const [snoozed, setSnoozed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(SNOOZE_KEY)
      .then(until => {
        if (cancelled) return;
        setSnoozed(!!until && Number(until) > Date.now());
        setSnoozeChecked(true);
      })
      .catch(() => { if (!cancelled) setSnoozeChecked(true); });
    return () => { cancelled = true; };
  }, []);

  const visible = snoozeChecked && !snoozed && !isLoading && tier === 'free' && status !== null && !isTeen;

  useEffect(() => {
    if (!visible) return;
    (async () => {
      try {
        const today = localToday();
        if ((await AsyncStorage.getItem(shownKey(kind))) === today) return;
        await AsyncStorage.setItem(shownKey(kind), today);
      } catch { /* telemetry is best-effort */ }
      logEvent('checkin_upsell_shown', { kind });
    })();
  }, [visible, kind]);

  if (!visible) return null;

  const copy = CHECKIN_CARD_COPY[kind];

  const onUpgrade = () => {
    logEvent('checkin_upsell_tapped', { kind });
    router.push(paywallRoute('checkin_card'));
  };

  const onNotNow = () => {
    logEvent('checkin_upsell_dismissed', { kind, snooze_days: CHECKIN_CARD_SNOOZE_DAYS });
    setSnoozed(true);
    AsyncStorage.setItem(SNOOZE_KEY, String(Date.now() + CHECKIN_CARD_SNOOZE_DAYS * 86_400_000)).catch(() => {});
  };

  return (
    <View style={styles.card} accessibilityRole="summary">
      <Text style={styles.eyebrow}>Premium</Text>
      <Text style={styles.line}>{copy.line}</Text>
      <View style={styles.actions}>
        <TouchableOpacity onPress={onNotNow} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button">
          <Text style={styles.notNow}>Not now</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cta} onPress={onUpgrade} activeOpacity={0.85} accessibilityRole="button">
          <Text style={styles.ctaText}>{copy.cta}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#c9a84c12',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#c9a84c44',
  },
  eyebrow: {
    color: '#c9a84c',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  line: { color: '#d8d8d8', fontSize: 14, lineHeight: 21 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 14,
    gap: 18,
  },
  notNow: { color: '#888', fontSize: 14 },
  cta: {
    backgroundColor: '#c9a84c',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  ctaText: { color: '#1a1a2e', fontSize: 14, fontWeight: '700' },
});
