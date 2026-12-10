// Did this browser arrive from the Arete phone app?
//
// Since 1.4.6 the app opens /upgrade (paywall, Settings, Academy) in Safari,
// not the in-app browser (App Review 3.1.1). Safari has no Done button back
// to the app, so after checkout the member needs a way home. The app always
// arrives through /auth/handoff, which sets this cookie; the upgrade page
// reads it to show a "Back to Arete" link that opens the app.
//
// Not HttpOnly: the upgrade page is a client component and only needs to
// know the flag is there. It carries nothing about the member.

export const FROM_APP_COOKIE = 'arete_from_app';
export const FROM_APP_MAX_AGE = 60 * 60 * 24 * 7; // a week

// The app's URL scheme (app.json "scheme"). The bare scheme opens the app.
export const APP_RETURN_URL = 'arete://';

export function cameFromApp(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some(part => part.trim().startsWith(`${FROM_APP_COOKIE}=`));
}
