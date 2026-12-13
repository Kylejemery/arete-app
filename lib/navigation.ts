import { router } from 'expo-router';

/**
 * What every back button in the app does: return to the screen the member
 * came from. The fallback is only for a screen with nothing behind it, such
 * as one opened cold from a link, where there is no previous screen to go to.
 *
 * Back buttons used to send people to a fixed place (the Cabinet tab, the
 * Scrolls tab), which lost wherever they had actually come from. Use this
 * instead of router.replace or router.push in a back button.
 */
export function goBack(fallback: string = '/'): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallback as any);
}
