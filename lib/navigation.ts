import { router } from 'expo-router';
import { Platform } from 'react-native';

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

/**
 * Swipe from the left edge goes back on iPhone, the same as a back button.
 * The swipe drags the screen with the finger, so it needs the slide: with no
 * animation iOS has nothing to drag, and the screen would vanish the moment
 * a swipe began, with no way to change your mind. So on iOS screens slide in
 * from the right and slide away on back. Android keeps instant changes; its
 * own back gesture works either way.
 */
export const STACK_SCREEN_OPTIONS = {
  headerShown: false,
  animation: Platform.OS === 'ios' ? 'default' : 'none',
  gestureEnabled: true,
  contentStyle: { backgroundColor: '#1a1a2e' },
} as const;
