import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getAcademyPlace, type AcademyPlace } from '@/lib/academyResume';

/**
 * The Academy on Home. Before a first visit it introduces the courses; after
 * one it names the page the student was last on, and a tap reopens the
 * in-app Academy there (app/academy.tsx reads the same saved place).
 */
export default function AcademyCard() {
  const router = useRouter();
  const [place, setPlace] = useState<AcademyPlace | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getAcademyPlace()
        .then(p => { if (!cancelled) setPlace(p); })
        .catch(() => { /* never block Home over a card */ });
      return () => { cancelled = true; };
    }, [])
  );

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.8}
      onPress={() => router.push('/academy' as any)}
      accessibilityRole="button"
      accessibilityLabel={place ? `Continue in the Academy: ${place.label}` : 'Open the Academy'}
    >
      <View style={styles.icon}>
        <Ionicons name="school-outline" size={22} color="#c9a84c" />
      </View>
      <View style={styles.body}>
        <Text style={styles.label}>The Academy</Text>
        {place ? (
          <>
            <Text style={styles.text}>Pick up where you left off</Text>
            <Text style={styles.place}>{place.label}</Text>
          </>
        ) : (
          <Text style={styles.text}>Courses in the Stoic tradition. PHIL 701 is open to everyone.</Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#c9a84c" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2a2a3e',
    padding: 18,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#c9a84c1a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 4 },
  label: {
    fontSize: 10,
    fontWeight: '700',
    color: '#c9a84c88',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  text: { color: '#fff', fontSize: 15, lineHeight: 21 },
  place: { color: '#c9a84c', fontSize: 12, fontWeight: '600', marginTop: 2 },
});
