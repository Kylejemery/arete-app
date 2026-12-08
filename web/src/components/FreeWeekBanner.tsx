'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { logEvent } from '@/lib/events';
import { fetchFreeWeek, type FreeWeekInfo } from '@/lib/freeWeek';
import { upgradeHref } from '@/lib/paywall';
import {
  FREE_WEEK_BANNER_SNOOZE_DAYS,
  FREE_WEEK_ENDED_OFFER_DAYS,
  freeWeekBannerCopy,
} from '@/lib/paywallCopy';
import { useAgeStatus } from '@/lib/useAgeStatus';
import { useSubscription } from '@/lib/useSubscription';

// Web port of components/FreeWeekBanner.tsx in the phone app: the free
// Premium week on Home. During the week it counts down and links to
// /upgrade, where a plan chosen now bills only once the week is over; its X
// hides it for FREE_WEEK_BANNER_SNOOZE_DAYS. After the week, a free member
// sees one offer for FREE_WEEK_ENDED_OFFER_DAYS; its X hides it for good.
// Never for teens (Run B, Part B5), for a member who has subscribed, or
// while the tier or age band is still loading.

const snoozeKey = (uid: string) => `arete:free_week_banner_snoozed_until:${uid}`;
const endedKey = (uid: string) => `arete:free_week_ended_dismissed:${uid}`;
const shownKey = (uid: string, state: string) => `arete:free_week_banner_shown:${uid}:${state}`;

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readHidden(uid: string, state: 'active' | 'ended', endsAt: number | null): boolean {
  try {
    if (state === 'active') {
      const until = window.localStorage.getItem(snoozeKey(uid));
      return !!until && Number(until) > Date.now();
    }
    // The ended offer runs for FREE_WEEK_ENDED_OFFER_DAYS, then stops.
    if (endsAt != null && Date.now() - endsAt >= FREE_WEEK_ENDED_OFFER_DAYS * 86_400_000) return true;
    return !!window.localStorage.getItem(endedKey(uid));
  } catch {
    return false;
  }
}

export default function FreeWeekBanner() {
  const { isPremium, loading } = useSubscription();
  const { status, isTeen } = useAgeStatus();
  const [info, setInfo] = useState<FreeWeekInfo | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchFreeWeek().then(fw => {
      if (cancelled) return;
      setInfo(fw);
      if (fw.userId && (fw.state === 'active' || fw.state === 'ended')) setHidden(readHidden(fw.userId, fw.state, fw.endsAt));
    });
    return () => { cancelled = true; };
  }, []);

  const state = info?.state ?? 'none';
  const endsAt = info?.endsAt ?? null;
  const userId = info?.userId ?? null;
  const ready = !loading && status !== null && !isTeen;
  const visible =
    !hidden && !!userId && endsAt != null && ready && !info?.subscribed &&
    ((state === 'active' && isPremium) ||
      (state === 'ended' && !isPremium));

  useEffect(() => {
    if (!visible || !userId) return;
    try {
      const key = shownKey(userId, state);
      if (window.localStorage.getItem(key) === localToday()) return;
      window.localStorage.setItem(key, localToday());
    } catch { /* telemetry is best-effort */ }
    logEvent('free_week_banner_shown', { state });
  }, [visible, userId, state]);

  if (!visible || endsAt == null || !userId || (state !== 'active' && state !== 'ended')) return null;

  const copy = freeWeekBannerCopy(state, endsAt);

  const dismiss = () => {
    setHidden(true);
    logEvent('free_week_banner_dismissed', { state });
    try {
      if (state === 'active') {
        window.localStorage.setItem(snoozeKey(userId), String(Date.now() + FREE_WEEK_BANNER_SNOOZE_DAYS * 86_400_000));
      } else {
        window.localStorage.setItem(endedKey(userId), String(Date.now()));
      }
    } catch { /* ignore */ }
  };

  return (
    <div className="px-4 pt-4">
      <div
        className="flex items-center gap-4 rounded-xl transition-colors hover:bg-white/[0.06]"
        style={{ background: 'rgba(201,168,76,0.08)', border: '1px solid rgba(201,168,76,0.35)' }}
      >
        <Link
          href={upgradeHref(state === 'active' ? 'free_week' : 'free_week_ended')}
          onClick={() => logEvent('free_week_banner_tapped', { state })}
          className="flex flex-1 items-center gap-4 p-4 min-w-0"
        >
          <span
            className="w-9 h-9 flex items-center justify-center rounded-full text-[15px]"
            style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c', border: '1px solid rgba(201,168,76,0.5)', fontWeight: 700 }}
          >
            7
          </span>
          <span className="flex-1 min-w-0">
            <span
              className="block text-[9.5px] tracking-[1.6px] uppercase"
              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
            >
              {copy.kicker}
            </span>
            <span
              className="block text-[17px] font-medium mt-0.5"
              style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
            >
              {copy.text}
            </span>
          </span>
          <span style={{ color: '#c9a84c' }}>›</span>
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Hide this"
          className="mr-3 w-8 h-8 flex items-center justify-center rounded-full text-[18px] leading-none hover:bg-white/[0.08]"
          style={{ color: '#9aa0a6' }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
