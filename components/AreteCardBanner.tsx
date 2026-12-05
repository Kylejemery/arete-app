import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import {
  BANNER_FILLED_ENOUGH,
  cardBannerDismissKey,
  cardProgress,
  defaultCardYear,
  getCard,
  isCardBannerSeason,
} from '@/lib/areteCard';

/**
 * The New Year banner on Home: "Write your 2027 Arete card". Shown from
 * December 15 through January 31, then gone on its own. The X hides it for
 * that card year (remembered on this device, per user), and it also stops
 * showing once a few goal squares have words in them. A tap opens the card.
 * The web twin is web/src/components/AreteCardBanner.tsx.
 */
export default function AreteCardBanner() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const year = defaultCardYear();

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          if (!isCardBannerSeason()) { setVisible(false); return; }
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) { setVisible(false); return; }
          const y = defaultCardYear();
          const dismissed = await AsyncStorage.getItem(cardBannerDismissKey(user.id, y));
          if (dismissed) { if (!cancelled) setVisible(false); return; }
          const squares = await getCard(user.id, y);
          if (cancelled) return;
          setUserId(user.id);
          setVisible(cardProgress(squares).written < BANNER_FILLED_ENOUGH);
        } catch {
          // Never block Home over a banner.
        }
      })();
      return () => { cancelled = true; };
    }, [])
  );

  if (!visible) return null;

  const dismiss = async () => {
    setVisible(false);
    if (!userId) return;
    try { await AsyncStorage.setItem(cardBannerDismissKey(userId, year), String(Date.now())); } catch { /* ignore */ }
  };

  return (
    <TouchableOpacity
      style={styles.banner}
      activeOpacity={0.85}
      onPress={() => router.push(`/arete-card?year=${year}` as any)}
      accessibilityLabel={`Write your ${year} Arete card`}
    >
      <View style={styles.letters}>
        <Text style={styles.lettersText}>ARETE</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.kicker}>New Year</Text>
        <Text style={styles.text}>Write your {year} Arete card</Text>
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
  letters: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(201, 168, 76, 0.5)',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  lettersText: { color: '#c9a84c', fontSize: 12, fontWeight: '800', letterSpacing: 2 },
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
