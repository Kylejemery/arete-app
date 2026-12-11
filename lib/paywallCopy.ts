// Paywall copy shared by the mobile paywall (app/paywall.tsx) and the web
// /upgrade page (retention plan R11). lib/paywallCopy.ts in the mobile app
// is the same file; there is no package shared by both builds, so change
// both together. Keys are PaywallSource values (lib/paywall.ts).

export interface PaywallHeaderCopy {
  title: string;
  subtitle: string;
}

// What Premium is, in outcomes rather than feature names. Shown above the
// plans on both paywalls. The Stripe product description in the dashboard
// should say the same thing.
export const PREMIUM_BENEFITS: string[] = [
  'Five counselors answer together, and disagree with each other.',
  '50 messages a day, with longer and deeper replies.',
  'Your full Weekly Insight, not the three line preview.',
  'Build your own Cabinet from all 23 counselors.',
  'Let your Cabinet see your sleep, calendar and screen time, and hold you to them.',
];

// A daily limit mid conversation (activation 7.1, retention plan R1): the
// header speaks to that exact conversation and names the counselor.
export const LIMIT_SOURCES: ReadonlySet<string> = new Set([
  'cabinet_daily_limit',
  'cabinet_limit_card',
  'counselor_daily_limit',
]);

export function limitHeaderCopy(counselor?: string | null): PaywallHeaderCopy {
  const who = counselor ? String(counselor).slice(0, 40) : 'your Cabinet';
  return {
    title: `Keep talking with ${who}`,
    subtitle: 'Your conversation is saved exactly where you left off, your unsent message included. Premium picks it up from there.',
  };
}

// Source specific headline copy: whoever arrives from a tease lands on a
// paywall that speaks to the exact thing they just reached for. Sources not
// listed fall back to the generic header.
export const SOURCE_COPY: Record<string, PaywallHeaderCopy> = {
  insight_tease: {
    title: 'See the whole pattern',
    subtitle: 'Your counselors noticed something in your week. Premium shows the full pattern: what they saw, where it shows up in your check ins, and one thing to try.',
  },
  locked_counselor: {
    title: 'Bring them to the table',
    subtitle: 'Free seats three counselors. Premium opens all 23, in the Cabinet and one on one.',
  },
  custom_cabinet: {
    title: 'Build your own Cabinet',
    subtitle: 'Choose three to five voices from all 23 counselors, and change them whenever your life does.',
  },
  cabinet_select_locked: {
    title: 'Bring them to the table',
    subtitle: 'Free seats three counselors. Premium opens all 23, in the Cabinet and one on one.',
  },
  cabinet_minds: {
    title: 'Choose each counselor\'s mind',
    subtitle: 'Premium lets you pick the model behind every voice, for deeper and longer replies.',
  },
  shared_daily_limit: {
    title: 'Keep the session going',
    subtitle: 'Shared sessions pause at the free limit. Premium keeps both of you talking with the Cabinet.',
  },
  shared_invite_gate: {
    title: 'Bring someone to the table',
    subtitle: 'Premium members host shared sessions: you and a partner, each with your own profile, one Cabinet answering both.',
  },
  shared_guest_banner: {
    title: 'Host your own sessions',
    subtitle: 'You were a guest this time. Premium lets you invite anyone into your Cabinet.',
  },
  library_margin_note: {
    title: 'The corpus writes in the margins',
    subtitle: 'Premium readers get the corpus\'s own notes beside every passage in the Library.',
  },
  symposium_daily_limit: {
    title: 'Keep the dialogue going',
    subtitle: 'Free allows five Symposium dialogues a day. Premium allows fifty.',
  },
  module_limit: {
    title: 'Keep every practice',
    subtitle: 'Free keeps one practice on Home at a time. Premium keeps all you choose, each tuned your way.',
  },
  attend_cabinet_sight: {
    title: 'Let them see your hours',
    subtitle: 'Your counselors see your screen time signals and hold you to the limit you set yourself.',
  },
  attend_context_tease: {
    title: 'They could see this',
    subtitle: 'Your counselors see your screen time signals and hold you to the limit you set yourself.',
  },
  attend_watchlists: {
    title: 'Name your distractions',
    subtitle: 'Watchlists let the Cabinet call it out by name: "your Instagram list crossed two hours today."',
  },
  attend_focus_block: {
    title: 'The Cabinet holds the door',
    subtitle: 'Your chosen apps and websites stay shielded for the length of every focus session.',
  },
  health_cabinet_sight: {
    title: 'Let them see your nights',
    subtitle: 'Sleep, steps, and training: your counselors speak to the day you actually lived.',
  },
  calendar_cabinet_sight: {
    title: 'Let them see your day',
    subtitle: 'Your counselors read today\'s calendar and hold it beside the things you said matter.',
  },
  agora_comment: {
    title: 'Write in the Agora',
    subtitle: 'Reading the Agora is free. Commenting on an essay, and submitting your own, is for subscribers.',
  },
  agora_submit: {
    title: 'Write for the Agora',
    subtitle: 'Subscribers submit essays. An editor reads every one before it appears, open to argument.',
  },
  whats_new_cabinet_sight: {
    title: 'The Cabinet sees more',
    subtitle: 'Screen time, sleep, and your calendar: counselors who speak to the day you actually lived.',
  },
  settings_upgrade: {
    title: 'Everything Premium opens',
    subtitle: 'More counselors, more conversations, and a Cabinet that sees the day you actually lived.',
  },
  checkin_card: {
    title: 'Let them see the day you live',
    subtitle: 'Premium lets your counselors read your sleep and today\'s calendar before they answer your check in, and shows the whole pattern in your Weekly Insight.',
  },
  free_week: {
    title: 'Keep Premium after this week',
    subtitle: 'Your first week of Premium is free. Choose a plan now and nothing is charged until the week is over.',
  },
  free_week_ended: {
    title: 'Your Premium week is over',
    subtitle: 'Everything you wrote is still here. Premium brings back the full Cabinet, longer conversations and the whole Weekly Insight.',
  },
  academy_upgrade: {
    title: 'The whole Academy',
    subtitle: 'Premium opens the full curriculum, the Practicum, Papers and the Composer. One subscription covers the Academy and the app.',
  },
};

// The card under the Cabinet's check-in reply (free members only). The
// check-in is what free members use most, and it was the one place they
// never met Premium. One line on what Premium would add to the check-in
// they just did: in the morning, the context the counselors could read
// before answering; at night, the week the check-ins add up to. Both are
// true today: gatherAppContext adds Health and Calendar to the check-in for
// paid tiers, check-in replies are saved to the Cabinet thread that the
// nightly journal agent reads for the Weekly Insight, and free sees that
// insight as a three line preview.
export type CheckinKind = 'morning' | 'evening';

export const CHECKIN_CARD_COPY: Record<CheckinKind, { line: string; cta: string }> = {
  morning: {
    line: 'With Premium, your counselors can read your sleep and today\'s calendar before they answer, so they speak to the day you actually have.',
    cta: 'See what Premium adds',
  },
  evening: {
    line: 'Each week your counselors look back over your journal and these check ins for a Weekly Insight. Free shows a three line preview. Premium shows the whole pattern they noticed.',
    cta: 'See what Premium adds',
  },
};

// "Not now" hides the card for this many days, so it stays quiet for anyone
// who has said no rather than appearing under every check-in.
export const CHECKIN_CARD_SNOOZE_DAYS = 7;

// Premium first week. A new adult member gets seven days of Premium with no
// card (migration premium_free_week). The banner on Home counts the week
// down and, once it ends, offers Premium once more. The trial lines on the
// paywall and /upgrade follow the member's week: during it, checkout bills
// when the week ends; after it, checkout starts the plan right away, because
// the free week took the place of the card trial.
export type FreeWeekState = 'none' | 'active' | 'ended';

export function freeWeekState(endsAt: number | null, now: number = Date.now()): FreeWeekState {
  if (endsAt == null || !Number.isFinite(endsAt)) return 'none';
  return endsAt > now ? 'active' : 'ended';
}

// Whole days left, counting a part day as a day ("1 day left" on the last day).
export function freeWeekDaysLeft(endsAt: number, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((endsAt - now) / 86_400_000));
}

export function formatFreeWeekDate(endsAt: number): string {
  return new Date(endsAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

// The banner shows the ended offer for this many days after the week, then
// goes quiet for good.
export const FREE_WEEK_ENDED_OFFER_DAYS = 14;
// The X on the countdown hides it for this many days.
export const FREE_WEEK_BANNER_SNOOZE_DAYS = 3;

export function freeWeekBannerCopy(state: 'active' | 'ended', endsAt: number, now: number = Date.now()): { kicker: string; text: string } {
  if (state === 'active') {
    const days = freeWeekDaysLeft(endsAt, now);
    return {
      kicker: 'Your Premium week',
      text: `Premium is free for your first week. ${days} ${days === 1 ? 'day' : 'days'} left.`,
    };
  }
  return { kicker: 'Your Premium week', text: 'Your free week is over. Keep Premium?' };
}

// The trial wording on the paywall and /upgrade. `line` sits under the
// header (null hides it), `note` under the plans, `cta` on the buy button.
export function trialCopy(state: FreeWeekState, endsAt: number | null): { line: string | null; note: string; cta: string } {
  if (state === 'active' && endsAt != null) {
    const date = formatFreeWeekDate(endsAt);
    return {
      line: `Your free Premium week runs until ${date}`,
      note: `Choose a plan now and nothing is charged until your free week ends on ${date}. Cancel before then and you won't be charged.`,
      cta: 'Keep Premium',
    };
  }
  if (state === 'ended') {
    return {
      line: null,
      note: 'You had your free week, so checkout starts your plan right away.',
      cta: 'Subscribe',
    };
  }
  return {
    line: 'New members start with a 7-day free trial',
    note: "New subscribers get 7 days free. If you've subscribed before, your plan starts right away.",
    cta: 'Start free trial',
  };
}

// The same three lines when the plan is bought through the App Store. Apple
// bills at purchase unless the product carries an introductory free trial
// (set in App Store Connect, read back as `introOffer`, e.g. "1 week free"),
// so the web promise of "nothing is charged until your free week ends" must
// not appear here.
export function appleTrialCopy(
  state: FreeWeekState,
  endsAt: number | null,
  introOffer: string | null,
): { line: string | null; note: string; cta: string } {
  const freeWeekLine = state === 'active' && endsAt != null
    ? `Your free Premium week runs until ${formatFreeWeekDate(endsAt)}`
    : null;
  if (introOffer) {
    return {
      line: freeWeekLine ?? `New subscribers start with ${introOffer}`,
      note: `New subscribers start with ${introOffer}, then the plan renews at the price shown. If you've had an App Store trial for Arete before, the plan starts right away.`,
      cta: state === 'active' ? 'Keep Premium' : 'Start free trial',
    };
  }
  return {
    line: freeWeekLine,
    note: state === 'active'
      ? 'The App Store starts your plan, and its first charge, today. Your free week stays yours until it ends.'
      : 'The App Store starts your plan, and its first charge, today.',
    cta: state === 'active' ? 'Keep Premium' : 'Subscribe',
  };
}

// The header for a paywall opened from `src`. Limit sources name the
// counselor; other known sources use SOURCE_COPY; anything else gets null
// and the caller shows its generic header.
export function headerCopyForSource(src: string | null | undefined, counselor?: string | null): PaywallHeaderCopy | null {
  const key = String(src ?? '');
  if (LIMIT_SOURCES.has(key)) return limitHeaderCopy(counselor);
  return SOURCE_COPY[key] ?? null;
}

// The first sentence of an insight, for the free tier Journal tease
// (audit section 5.3). Falls back to the whole text when no sentence end
// is found.
export function firstSentence(text: string): string {
  const trimmed = String(text ?? '').trim();
  const match = trimmed.match(/^[\s\S]*?[.!?](?=\s|$)/);
  return (match ? match[0] : trimmed).trim();
}
