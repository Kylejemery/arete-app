import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

// ─── Where the student left off in the Academy ───────────────────────────────
// The in-app Academy (app/academy.tsx) records the last Academy page it
// showed, per user and on this device only, so the next visit reopens there
// and the Home card (components/AcademyCard.tsx) can name it. Nothing goes to
// the server.

export const ACADEMY_ORIGIN = 'https://academy.pursuearete.com';

export interface AcademyPlace {
  /** Path plus query on the Academy, e.g. /dashboard/courses/phil-702 */
  path: string;
  /** A short label for the place, e.g. "PHIL 702" */
  label: string;
  /** When it was last seen, ms since epoch */
  at: number;
}

const keyFor = (userId: string) => `academy:last-place:${userId}`;

// Pages not worth returning to: sign-in and sign-up, the auth hops, and the
// dashboard itself (the default start).
const SKIP = [/^\/(login|signup|forgot-password|reset-password)(\/|$)/, /^\/auth(\/|$)/, /^\/dashboard\/?$/, /^\/?$/];

const NAMED: { re: RegExp; label: (m: RegExpMatchArray) => string }[] = [
  { re: /^\/dashboard\/courses\/([a-z]+)-?(\d+)/i, label: m => `${m[1].toUpperCase()} ${m[2]}` },
  { re: /^\/dashboard\/courses\/?$/, label: () => 'Courses' },
  { re: /^\/dashboard\/practicum/, label: () => 'The Practicum' },
  { re: /^\/dashboard\/papers/, label: () => 'Papers' },
  { re: /^\/dashboard\/composer/, label: () => 'The Composer' },
  { re: /^\/dashboard\/lexicon/, label: () => 'The Lexicon' },
  { re: /^\/dashboard\/drill/, label: () => 'The Vocab Drill' },
  { re: /^\/dashboard\/examine/, label: () => 'The Daily Examination' },
  { re: /^\/dashboard\/courtyard/, label: () => 'The Courtyard' },
  { re: /^\/(dashboard\/)?library/, label: () => 'The Library' },
  { re: /^\/framework/, label: () => 'The Framework' },
  { re: /^\/observatory/, label: () => 'The Observatory' },
];

/** The Academy place a WebView URL stands for, or null when it isn't one to keep. */
export function placeFromUrl(url: string): AcademyPlace | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.origin !== ACADEMY_ORIGIN) return null;
  const path = parsed.pathname;
  if (SKIP.some(re => re.test(path))) return null;
  for (const { re, label } of NAMED) {
    const m = path.match(re);
    if (m) return { path: path + parsed.search, label: label(m), at: Date.now() };
  }
  // Anything else on the Academy: name it from its last path segment.
  const last = path.split('/').filter(Boolean).pop() ?? '';
  const words = decodeURIComponent(last).replace(/[-_]+/g, ' ').trim();
  if (!words) return null;
  return { path: path + parsed.search, label: words.charAt(0).toUpperCase() + words.slice(1), at: Date.now() };
}

async function currentUserId(): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function getAcademyPlace(): Promise<AcademyPlace | null> {
  const userId = await currentUserId();
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const place = JSON.parse(raw) as AcademyPlace;
    return typeof place?.path === 'string' && place.path.startsWith('/') && !place.path.startsWith('//')
      ? place
      : null;
  } catch {
    return null;
  }
}

export async function saveAcademyPlace(place: AcademyPlace): Promise<void> {
  const userId = await currentUserId();
  if (!userId) return;
  try {
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(place));
  } catch {
    // Remembering the place is a convenience; never fail over it.
  }
}
