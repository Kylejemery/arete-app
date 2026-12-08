'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { logEvent } from '@/lib/events';
import { upgradeHref } from '@/lib/paywall';
import { CHECKIN_CARD_COPY, CHECKIN_CARD_SNOOZE_DAYS, type CheckinKind } from '@/lib/paywallCopy';
import { useAgeStatus } from '@/lib/useAgeStatus';
import { useSubscription } from '@/lib/useSubscription';

// Web port of components/CheckinPremiumCard.tsx in the phone app: a quiet
// Premium card under the Cabinet's check-in reply, for free members only.
// Never for teens (Run B, Part B5) or paid members, and not while either is
// still loading. "Not now" snoozes it for CHECKIN_CARD_SNOOZE_DAYS in this
// browser; checkin_upsell_shown is logged once a day per check-in kind.

const SNOOZE_KEY = 'arete:checkin_premium_card_snoozed_until';
const shownKey = (kind: CheckinKind) => `arete:checkin_premium_card_shown:${kind}`;

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readSnoozed(): boolean {
  try {
    const until = window.localStorage.getItem(SNOOZE_KEY);
    return !!until && Number(until) > Date.now();
  } catch {
    return false;
  }
}

export default function CheckinPremiumCard({ kind }: { kind: CheckinKind }) {
  const { isPremium, loading } = useSubscription();
  const { status, isTeen } = useAgeStatus();
  const [snoozed, setSnoozed] = useState<boolean | null>(null);

  useEffect(() => { setSnoozed(readSnoozed()); }, []);

  const visible = snoozed === false && !loading && !isPremium && status !== null && !isTeen;

  useEffect(() => {
    if (!visible) return;
    try {
      const today = localToday();
      if (window.localStorage.getItem(shownKey(kind)) === today) return;
      window.localStorage.setItem(shownKey(kind), today);
    } catch { /* telemetry is best-effort */ }
    logEvent('checkin_upsell_shown', { kind });
  }, [visible, kind]);

  if (!visible) return null;

  const copy = CHECKIN_CARD_COPY[kind];

  const onNotNow = () => {
    logEvent('checkin_upsell_dismissed', { kind, snooze_days: CHECKIN_CARD_SNOOZE_DAYS });
    setSnoozed(true);
    try {
      window.localStorage.setItem(SNOOZE_KEY, String(Date.now() + CHECKIN_CARD_SNOOZE_DAYS * 86_400_000));
    } catch { /* best effort */ }
  };

  return (
    <div
      className="mt-3 px-4 py-4"
      style={{
        background: 'rgba(201,168,76,0.07)',
        border: '1px solid rgba(201,168,76,0.3)',
        borderRadius: 16,
      }}
    >
      <div
        className="text-[10px] tracking-[1.6px] uppercase mb-2"
        style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
      >
        Premium
      </div>
      <p className="text-[14px] leading-relaxed" style={{ color: '#d8dee8' }}>
        {copy.line}
      </p>
      <div className="flex items-center justify-end gap-5 mt-3">
        <button type="button" onClick={onNotNow} className="text-[13px] hover:opacity-80" style={{ color: '#9aa0a6' }}>
          Not now
        </button>
        <Link
          href={upgradeHref('checkin_card')}
          onClick={() => logEvent('checkin_upsell_tapped', { kind })}
          className="text-[13px] font-semibold px-4 py-2 rounded-xl hover:opacity-90 transition-opacity"
          style={{ background: '#c9a84c', color: '#0f1724' }}
        >
          {copy.cta}
        </Link>
      </div>
    </div>
  );
}
