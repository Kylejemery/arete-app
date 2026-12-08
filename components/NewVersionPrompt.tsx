// "A new version of Arete" screen, shipped ONLY as an over-the-air update to
// the 1.4.3 binaries (builds 99 to 101, fingerprint runtime 9fc271e4). It lives
// on a branch cut from build 101's commit and is never merged to main: main's
// builds carry their own gate (components/UpdateGate.tsx, which needs the
// expo-application native module that build 101 does not have).
//
// Because this bundle can only ever load in those old binaries, it does not
// need to read the build number: whoever sees it is behind.
//
// Behaviour:
//   - The server's floor (GET /api/app/min-build, MIN_IOS_BUILD on Railway)
//     above 101 makes it mandatory: no "Not now".
//   - Otherwise it is a nudge: "Not now" hides it for a day.
//   - Fails toward the nudge. A failed or slow floor check never makes it
//     mandatory, because a wrong lock keeps people out of the app.
// Checked at launch and on every return to the foreground.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState, Linking, Modal, Platform, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { breadcrumb } from '@/lib/crashCapture';
import { logEvent } from '@/lib/events';
import { API_BASE_URL } from '@/services/claudeService';

const THIS_BUILD = 101;
const STORE_URL = 'https://apps.apple.com/us/app/arete-know-thyself/id6762371595';
const SNOOZE_KEY = 'arete.newVersionPrompt.snoozedUntil';
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 5000;

type Mode = 'hidden' | 'nudge' | 'required';

async function fetchFloor(): Promise<{ minBuild: number; storeUrl: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}/api/app/min-build`, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const minBuild = data?.ios?.minBuild;
    const storeUrl = typeof data?.ios?.storeUrl === 'string' && data.ios.storeUrl.startsWith('https://')
      ? data.ios.storeUrl
      : STORE_URL;
    return { minBuild: Number.isInteger(minBuild) ? minBuild : 0, storeUrl };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function snoozed(): Promise<boolean> {
  try {
    const until = Number(await AsyncStorage.getItem(SNOOZE_KEY));
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

export default function NewVersionPrompt() {
  const [mode, setMode] = useState<Mode>('hidden');
  const [storeUrl, setStoreUrl] = useState(STORE_URL);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let cancelled = false;
    const check = async () => {
      const floor = await fetchFloor();
      if (cancelled) return;
      if (floor) setStoreUrl(floor.storeUrl);
      if (floor && floor.minBuild > THIS_BUILD) {
        setMode((m) => {
          if (m !== 'required') {
            breadcrumb(`new version prompt: required (floor ${floor.minBuild})`);
            logEvent('update_prompt_shown', { mode: 'required', build: THIS_BUILD });
          }
          return 'required';
        });
        return;
      }
      if (await snoozed()) return;
      if (cancelled) return;
      setMode((m) => {
        if (m === 'hidden') {
          breadcrumb('new version prompt: nudge');
          logEvent('update_prompt_shown', { mode: 'nudge', build: THIS_BUILD });
          return 'nudge';
        }
        return m;
      });
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => { cancelled = true; sub.remove(); };
  }, []);

  if (mode === 'hidden') return null;

  const openStore = () => {
    logEvent('update_prompt_tapped', { mode, build: THIS_BUILD });
    Linking.openURL(storeUrl).catch(() => {});
  };

  const notNow = () => {
    logEvent('update_prompt_dismissed', { build: THIS_BUILD });
    AsyncStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS)).catch(() => {});
    setMode('hidden');
  };

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={() => { if (mode === 'nudge') notNow(); }}
    >
      <SafeAreaView style={styles.screen}>
        <View style={styles.body}>
          <Text style={styles.kicker}>ARETE</Text>
          <Text style={styles.title}>A new version of Arete is ready</Text>
          <Text style={styles.text}>
            {mode === 'required'
              ? 'This version of Arete is no longer supported. Update from the App Store to continue.'
              : 'Update from the App Store to get book notes and the note board, your 2027 Arete card, and faster Cabinet replies. This version won’t get any more improvements.'}
          </Text>
          <Text style={styles.reassure}>Your journal, Scrolls and counselors are kept with your account.</Text>
          <TouchableOpacity style={styles.primary} onPress={openStore} accessibilityRole="button">
            <Text style={styles.primaryText}>Update in the App Store</Text>
          </TouchableOpacity>
          {mode === 'nudge' ? (
            <TouchableOpacity style={styles.secondary} onPress={notNow} accessibilityRole="button">
              <Text style={styles.secondaryText}>Not now</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a1a2e' },
  body: { flex: 1, padding: 28, justifyContent: 'center', gap: 12 },
  kicker: { color: '#c9a84c', fontSize: 11, fontWeight: '700', letterSpacing: 3 },
  title: { color: '#ffffff', fontSize: 24, fontWeight: '700', marginBottom: 4 },
  text: { color: '#e0e0e0', fontSize: 15, lineHeight: 22 },
  reassure: { color: '#9a9a9a', fontSize: 13, lineHeight: 19, marginBottom: 16 },
  primary: { backgroundColor: '#c9a84c', borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
  primaryText: { color: '#1a1a2e', fontSize: 17, fontWeight: '700' },
  secondary: { paddingVertical: 14, alignItems: 'center' },
  secondaryText: { color: '#9a9a9a', fontSize: 15, fontWeight: '600' },
});
