'use client';

import { useEffect, useState } from 'react';

// ─── The Academy inside the Arete phone app ──────────────────────────────────
// The app opens the Academy in a WebView (app/academy.tsx) whose user agent
// ends in this mark, and that WebView listens for messages from the page.
// Keep the mark identical in both places.
//
// Why it matters: purchases inside the app follow App Review Guideline 3.1.1.
// The app's own paywall decides by storefront what it may show (no purchase
// path outside the US), so inside the app the Academy never opens Stripe
// itself. Every upgrade or manage-subscription control hands off to the app.
export const IN_APP_UA_MARK = 'AreteApp';

type AppBridge = { postMessage: (message: string) => void };

function bridge(): AppBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { ReactNativeWebView?: AppBridge }).ReactNativeWebView;
  return b && typeof b.postMessage === 'function' ? b : null;
}

/** True only in the Arete app's Academy WebView, and only on the client. */
export function isInApp(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.userAgent.includes(IN_APP_UA_MARK) && bridge() !== null;
}

/**
 * Same as isInApp(), as a hook: false on the server and on the first client
 * render (so hydration matches), then the real answer.
 */
export function useInApp(): boolean {
  const [inApp, setInApp] = useState(false);
  useEffect(() => { setInApp(isInApp()); }, []);
  return inApp;
}

/**
 * Ask the app to show its subscription screen: the paywall for a free member,
 * subscription management for a paid one. The app decides which. Returns
 * false when not in the app, so callers can fall back to the web path.
 */
export function openAppSubscription(): boolean {
  const b = isInApp() ? bridge() : null;
  if (!b) return false;
  b.postMessage(JSON.stringify({ type: 'open-subscription' }));
  return true;
}

/**
 * Ask the app to open a Cabinet chat with a counselor's question already
 * asked (app/academy.tsx handles it; builds before that handler ignore the
 * message). Returns false when not in the app, so callers can fall back to
 * the web app's chat.
 */
export function openAppCabinet(counselor: string, question: string): boolean {
  const b = isInApp() ? bridge() : null;
  if (!b) return false;
  b.postMessage(JSON.stringify({ type: 'open-cabinet', counselor, question }));
  return true;
}
