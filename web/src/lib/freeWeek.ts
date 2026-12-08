'use client'

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { freeWeekState, type FreeWeekState } from './paywallCopy';

// The member's free Premium week (migration premium_free_week): when it ends
// or ended, from profiles.free_week_ends_at, and whether they already
// subscribed, so the countdown banner steps aside for a member who has.
// The phone twin is lib/freeWeek.ts.

export interface FreeWeekInfo {
  loaded: boolean;
  userId: string | null;
  endsAt: number | null;
  state: FreeWeekState;
  subscribed: boolean;
}

const EMPTY: FreeWeekInfo = { loaded: false, userId: null, endsAt: null, state: 'none', subscribed: false };

export async function fetchFreeWeek(): Promise<FreeWeekInfo> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ...EMPTY, loaded: true };
    const [profile, subs] = await Promise.all([
      supabase.from('profiles').select('free_week_ends_at').eq('id', user.id).maybeSingle(),
      supabase.from('subscriptions').select('billing_source, status').eq('user_id', user.id),
    ]);
    const raw = (profile.data as { free_week_ends_at?: string | null } | null)?.free_week_ends_at ?? null;
    const endsAt = raw ? new Date(raw).getTime() : null;
    const subscribed = (subs.data ?? []).some(
      (s: { billing_source: string | null; status: string | null }) =>
        (s.billing_source === 'stripe' || s.billing_source === 'apple') &&
        ['active', 'trialing', 'past_due'].includes(s.status ?? ''),
    );
    return { loaded: true, userId: user.id, endsAt, state: freeWeekState(endsAt), subscribed };
  } catch {
    return { ...EMPTY, loaded: true };
  }
}

export function useFreeWeek(refreshKey: unknown = 0): FreeWeekInfo {
  const [info, setInfo] = useState<FreeWeekInfo>(EMPTY);
  useEffect(() => {
    let cancelled = false;
    fetchFreeWeek().then(i => { if (!cancelled) setInfo(i); });
    return () => { cancelled = true; };
  }, [refreshKey]);
  return info;
}
