import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAgeStatus } from '../hooks/useAgeStatus';
import { logEvent } from '@/lib/events';
import { fetchFreeWeek, type FreeWeekInfo } from '@/lib/freeWeek';
import { paywallRoute } from '@/lib/paywall';
import {
  FREE_WEEK_BANNER_SNOOZE_DAYS,
  FREE_WEEK_ENDED_OFFER_DAYS,
  freeWeekBannerCopy,
} from '@/lib/paywallCopy';
import { useSubscription } from '@/lib/useSubscription';

/**
 * The free Premium week on Home (migration premium_free_week).
 *
 * During the week it counts down ("Premium is free for your first week. 5
 * days left.") and a tap opens the paywall, where choosing a plan bills only
 * once the week is over. The X hides it for FREE_WEEK_BANNER_SNOOZE_DAYS.
 * A member who has already subscribed never sees it.
 *
 * After the week, a free member sees one offer ("Your free week is over.
 * Keep Premium?") for FREE_WEEK_ENDED_OFFER_DAYS; its X hides it for good.
 *
 * Never to teens (Run B, Part B5; they never get the week anyway), and not
 * while the tier or age band is still loading. The web twin is
 * web/src/components/FreeWeekBanner.tsx.
 */
const snoozeKey = (uid: string) => `arete:free_week_banner_snoozed_until:${uid}`;
const endedKey = (uid: string) => `arete:free_week_ended_dismissed:${uid}`;
const shownKey = (uid: string, state: string) => `arete:free_week_banner_shown:${uid}:${state}`;

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function FreeWeekBanner() {
  const router = useRouter();
  const { tier, isLoading } = useSubscription();
  const { status, isTeen } = useAgeStatus();
  const [info, setInfo] = useState<FreeWeekInfo | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [hidden, setHidden] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const fw = await fetchFreeWeek();
          if (cancelled) return;
          if (fw.state === 'none' || !fw.userId) { setInfo(fw); return; }
          let hide = false;
          if (fw.state === 'active') {
            const until = await AsyncStorage.getItem(snoozeKey(fw.userId));
            hide = !!until && Number(until) > Date.now();
          } else {
            // The ended offer runs for FREE_WEEK_ENDED_OFFER_DAYS, then stops.
            const stale = fw.endsAt != null && Date.now() - fw.endsAt >= FREE_WEEK_ENDED_OFFER_DAYS * 86_400_000;
            hide = stale || !!(await AsyncStorage.getItem(endedKey(fw.userId)));
          }
          if (cancelled) return;
          setUserId(fw.userId);
          setInfo(fw);
          setHidden(hide);
        } catch {
          // Never block Home over a banner.
        }
      })();
      return () => { cancelled = true; };
    }, [])
  );

  const state = info?.state ?? 'none';
  const endsAt = info?.endsAt ?? null;
  const tierReady = !isLoading && status !== null && !isTeen;
  const visible =
    !hidden && !!userId && endsAt != null && tierReady && !info?.subscribed &&
    ((state === 'active' && tier !== 'free') ||
      (state === 'ended' && tier === 'free'));

  useEffect(() => {
    if (!visible || !userId) return;
    (async () => {
      try {
        const key = shownKey(userId, state);
        if ((await AsyncStorage.getItem(key)) === localToday()) return;
        await AsyncStorage.setItem(key, localToday());
      } catch { /* telemetry is best-effort */ }
      logEvent('free_week_banner_shown', { state });
    })();
  }, [visible, userId, state]);

  if (!visible || endsAt == null || (state !== 'active' && state !== 'ended')) return null;

  const copy = freeWeekBannerCopy(state, endsAt);

  const onPress = () => {
    logEvent('free_week_banner_tapped', { state });
    router.push(paywallRoute(state === 'active' ? 'free_week' : 'free_week_ended'));
  };

  const dismiss = async () => {
    setHidden(true);
    logEvent('free_week_banner_dismissed', { state });
    if (!userId) return;
    try {
      if (state === 'active') {
        await AsyncStorage.setItem(snoozeKey(userId), String(Date.now() + FREE_WEEK_BANNER_SNOOZE_DAYS * 86_400_000));
      } else {
        await AsyncStorage.setItem(endedKey(userId), String(Date.now()));
      }
    } catch { /* ignore */ }
  };

  return (
    <TouchableOpacity style={styles.banner} activeOpacity={0.85} onPress={onPress} accessibilityLabel={copy.text}>
      <View style={styles.mark}>
        <Text style={styles.markText}>7</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.kicker}>{copy.kicker}</Text>
        <Text style={styles.text}>{copy.text}</Text>
      </View>
      <TouchableOpacity
        onPress={dismiss}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        accessibilityLabel="Hide this"
        style={styles.close}
      >
        <Ionicons name="close" size={18} color="#9aa0a6" />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(201, 168, 76, 0.09)',
    borderRadius: 12,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 10,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(201, 168, 76, 0.35)',
  },
  mark: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(201, 168, 76, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { color: '#c9a84c', fontSize: 15, fontWeight: '800' },
  body: { flex: 1, minWidth: 0 },
  kicker: {
    color: '#c9a84c',
    fontSize: 9.5,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  text: { color: '#e6eef8', fontSize: 15, fontWeight: '600', marginTop: 3 },
  close: { padding: 4 },
});
