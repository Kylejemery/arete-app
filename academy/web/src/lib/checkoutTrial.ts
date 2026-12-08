// The free trial a Stripe checkout carries, given what the member already had.
//
//   - Subscribed before (the Stripe row has held a subscription id): none.
//     A cancel and resubscribe never re-trials.
//   - Never had a free Premium week (migration premium_free_week): the card
//     trial, 7 days, as before.
//   - In their free week now: the trial ends when the week does, so choosing
//     a plan mid-week keeps Premium without a gap and bills once the week is
//     over. Stripe wants a trial_end at least 48 hours out, so in the week's
//     last two days the trial runs a little past the week.
//   - Free week over: none. The free week took the place of the card trial.
//
// trial_end is worked out from the 10-minute window the checkout's
// idempotency key uses, so a double click inside that window sends the same
// parameters and Stripe returns the same session rather than an error.
//
// web/src/lib/checkoutTrial.ts in the app is the original; this copy serves
// the Academy's checkout. Change both together.

export type TrialKind = 'card_trial' | 'free_week' | 'free_week_used' | 'subscribed_before';

export interface CheckoutTrial {
  kind: TrialKind;
  subscriptionData: { trial_period_days: number } | { trial_end: number } | Record<string, never>;
}

const HOUR = 3_600_000;
const DAY = 86_400_000;
export const CHECKOUT_IDEMPOTENCY_WINDOW_MS = 600_000;

export function checkoutTrial(opts: {
  subscribedBefore: boolean;
  freeWeekEndsAt: string | null | undefined;
  now?: number;
}): CheckoutTrial {
  const now = opts.now ?? Date.now();
  if (opts.subscribedBefore) return { kind: 'subscribed_before', subscriptionData: {} };
  const ends = opts.freeWeekEndsAt ? Date.parse(opts.freeWeekEndsAt) : NaN;
  if (!Number.isFinite(ends)) return { kind: 'card_trial', subscriptionData: { trial_period_days: 7 } };
  if (ends <= now) return { kind: 'free_week_used', subscriptionData: {} };
  const windowStart = Math.floor(now / CHECKOUT_IDEMPOTENCY_WINDOW_MS) * CHECKOUT_IDEMPOTENCY_WINDOW_MS;
  const earliest = Math.ceil(windowStart / HOUR) * HOUR + 49 * HOUR;
  const latest = windowStart + 8 * DAY;
  const trialEnd = Math.min(Math.max(ends, earliest), latest);
  return { kind: 'free_week', subscriptionData: { trial_end: Math.ceil(trialEnd / 1000) } };
}
