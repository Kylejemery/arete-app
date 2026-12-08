'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// ─── The free Premium week, as the Academy describes it ──────────────────────
// A new adult member gets seven days of Premium with no card (migration
// 20261208190722_premium_free_week). profiles.free_week_ends_at records it and
// outlives the grant row, so it is all the Academy needs to say the right
// thing about trials:
//
//   none    never had the week: checkout adds the 7 day card trial
//   active  in the week: Premium now, a plan picked now bills when it ends
//   used    week is over: checkout starts the plan right away
//
// The billing rule itself lives in lib/checkoutTrial; this only chooses words.

export type FreeWeekState = 'none' | 'active' | 'used';

export interface FreeWeekStanding {
  loaded: boolean;
  state: FreeWeekState;
  endsAt: string | null;
}

export function freeWeekStateFor(endsAt: string | null | undefined, now: number): FreeWeekState {
  if (!endsAt) return 'none';
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return 'none';
  return end > now ? 'active' : 'used';
}

export function formatFreeWeekEnd(endsAt: string): string {
  return new Date(endsAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

/** The line under the upgrade button or above the plans, for a free member. */
export function trialLine(state: FreeWeekState): string {
  return state === 'used'
    ? 'You had your free week, so your plan starts right away. Cancel anytime.'
    : 'New members get their first 7 days free. Cancel anytime.';
}

async function readFreeWeek(): Promise<FreeWeekStanding> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { loaded: true, state: 'none', endsAt: null };
  const { data, error } = await supabase
    .from('profiles')
    .select('free_week_ends_at')
    .eq('id', user.id)
    .maybeSingle();
  const endsAt = error ? null : ((data as { free_week_ends_at?: string | null } | null)?.free_week_ends_at ?? null);
  return { loaded: true, state: freeWeekStateFor(endsAt, Date.now()), endsAt };
}

export function useFreeWeek(): FreeWeekStanding {
  const [standing, setStanding] = useState<FreeWeekStanding>({ loaded: false, state: 'none', endsAt: null });

  useEffect(() => {
    let cancelled = false;
    readFreeWeek().then(s => { if (!cancelled) setStanding(s); });
    return () => { cancelled = true; };
  }, []);

  return standing;
}
