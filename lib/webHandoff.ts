import * as WebBrowser from 'expo-web-browser';
import { AppState, Linking } from 'react-native';
import { supabase } from '@/lib/supabase';

const WEB_ORIGIN = 'https://app.pursuearete.com';

/**
 * Open a page on the web app already signed in as the current user.
 *
 * The app's Supabase session lives in device storage and the web app's in
 * browser cookies, so a plain link lands on /login. Instead we ask the web
 * app (authenticated with our JWT) for a one-time sign-in link that creates
 * the browser session and forwards to `path`. Any failure — offline, signed
 * out, server error — falls back to opening the plain URL, which is exactly
 * the old behaviour: the user can still log in by hand.
 *
 * Resolves when the in-app browser is dismissed, so callers can re-read
 * entitlement afterwards.
 */
export async function openWebSignedIn(path: string): Promise<void> {
  const target = await signedInUrl('web', path);
  try {
    await WebBrowser.openBrowserAsync(target);
  } catch {
    // browser failed to open; nothing more to do
  }
}

/**
 * Open a page on the web app, signed in, in the device's default browser
 * (Safari) rather than the in-app browser.
 *
 * Use this for every subscription purchase or management page. App Review
 * Guideline 3.1.1 rejected 1.4.6 (Dec 10, 2026) because /upgrade and Stripe
 * checkout opened in SFSafariViewController, which Apple counts as buying
 * inside the app. On the US storefront an app may link out to the default
 * browser to pay, so checkout has to leave the app.
 *
 * Resolves when the member comes back to the app (or at once if the browser
 * could not be opened), so callers can re-read entitlement afterwards. The
 * AppState listener in useSubscription also refreshes the tier on return.
 */
export async function openWebSignedInExternal(path: string): Promise<void> {
  const target = await signedInUrl('web', path);
  let left = false;
  let resolveReturn: () => void = () => {};
  const returned = new Promise<void>(resolve => { resolveReturn = resolve; });
  const sub = AppState.addEventListener('change', state => {
    if (state !== 'active') left = true;
    else if (left) resolveReturn();
  });
  try {
    await Linking.openURL(target);
  } catch {
    // Safari failed to open; nothing more to do
    resolveReturn();
  }
  await returned;
  sub.remove();
}

const ACADEMY_ORIGIN = 'https://academy.pursuearete.com';

/**
 * Resolve a URL that lands on `path` already signed in — on the web app or
 * the Academy (same Supabase project, so the same one-time link works for
 * both). Falls back to the plain URL on any failure.
 */
export async function signedInUrl(target: 'web' | 'academy', path: string): Promise<string> {
  const origin = target === 'academy' ? ACADEMY_ORIGIN : WEB_ORIGIN;
  const fallback = `${origin}${path}`;

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return fallback;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${WEB_ORIGIN}/api/auth/handoff`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ next: path, target }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && typeof data?.url === 'string' && data.url.startsWith(origin)) {
        return data.url;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // fall through to the plain URL
  }
  return fallback;
}
