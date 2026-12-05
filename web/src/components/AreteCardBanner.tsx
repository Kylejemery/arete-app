'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import {
  BANNER_FILLED_ENOUGH,
  cardBannerDismissKey,
  cardProgress,
  defaultCardYear,
  getCard,
  isCardBannerSeason,
} from '@/lib/areteCard';

/**
 * The New Year banner on Home: "Write your 2027 Arete card". Shown from
 * December 15 through January 31, then gone on its own. The X hides it for
 * that card year (remembered in this browser, per user), and it also stops
 * showing once a few goal squares have words in them. A click opens the card.
 * The phone twin is components/AreteCardBanner.tsx.
 */
export default function AreteCardBanner() {
  const [visible, setVisible] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const year = defaultCardYear();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!isCardBannerSeason()) return;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        let dismissed: string | null = null;
        try { dismissed = window.localStorage.getItem(cardBannerDismissKey(user.id, year)); } catch { /* ignore */ }
        if (dismissed) return;
        const squares = await getCard(user.id, year);
        if (cancelled) return;
        setUserId(user.id);
        setVisible(cardProgress(squares).written < BANNER_FILLED_ENOUGH);
      } catch {
        // Never block Home over a banner.
      }
    })();
    return () => { cancelled = true; };
  }, [year]);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    if (!userId) return;
    try { window.localStorage.setItem(cardBannerDismissKey(userId, year), String(Date.now())); } catch { /* ignore */ }
  };

  return (
    <div className="px-4 pt-4">
      <div
        className="flex items-center gap-4 rounded-xl transition-colors hover:bg-white/[0.06]"
        style={{ background: 'rgba(201,168,76,0.08)', border: '1px solid rgba(201,168,76,0.35)' }}
      >
        <Link href={`/goals/card?year=${year}`} className="flex flex-1 items-center gap-4 p-4 min-w-0">
          <span
            className="text-[12px] tracking-[2px] px-2 py-1.5 rounded-md"
            style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c', border: '1px solid rgba(201,168,76,0.5)', fontWeight: 700 }}
          >
            ARETE
          </span>
          <span className="flex-1 min-w-0">
            <span
              className="block text-[9.5px] tracking-[1.6px] uppercase"
              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
            >
              New Year
            </span>
            <span
              className="block text-[17px] font-medium mt-0.5"
              style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
            >
              Write your {year} Arete card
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
