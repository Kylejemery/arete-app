'use client';

import { useAgeStatus } from '@/lib/useAgeStatus';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSubscription } from '@/lib/useSubscription';
import { supabase } from '@/lib/supabase';
import { logEvent, logEventNow } from '@/lib/events';
import { isPaywallSource } from '@/lib/paywall';
import { headerCopyForSource, PREMIUM_BENEFITS, trialCopy } from '@/lib/paywallCopy';
import { useFreeWeek } from '@/lib/freeWeek';
import { takeLimitReturn } from '@/lib/limitDraft';
import { APP_RETURN_URL, cameFromApp } from '@/lib/fromApp';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

type PlanKey = 'monthly' | 'yearly' | 'pro';

const PLANS: {
  key: PlanKey;
  name: string;
  price: string;
  cadence: string;
  blurb: string;
  bestValue?: boolean;
}[] = [
  {
    key: 'monthly',
    name: 'Premium Monthly',
    price: '$9.99',
    cadence: '/month',
    blurb: 'Full counselor library, custom cabinet, and premium features.',
  },
  {
    key: 'yearly',
    name: 'Premium Yearly',
    price: '$79.99',
    cadence: '/year',
    blurb: 'Everything in Premium. Save 33%, about four months free.',
    bestValue: true,
  },
  {
    key: 'pro',
    name: 'Pro',
    price: '$19.99',
    cadence: '/month',
    blurb: 'For the most committed: everything in Premium and first access to new features.',
  },
];

const TIER_LABELS: Record<string, string> = {
  premium: 'Arete Premium',
  scholar: 'Arete Scholar',
  pro: 'Arete Pro',
};

function UpgradeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = searchParams.get('status');
  const srcParam = searchParams.get('src');
  const source: string = isPaywallSource(srcParam) ? srcParam : 'unknown';
  // The gate that sent the member here speaks first (retention plan R11):
  // the same copy the mobile paywall shows for this source.
  const headerCopy = headerCopyForSource(srcParam, searchParams.get('counselor'));
  const { tier, isPremium, loading } = useSubscription();
  // The free Premium week (migration premium_free_week). A member in it is
  // Premium, but the plans still show, so they can keep Premium: checkout
  // bills when the week ends. After the week, the plan starts right away.
  const freeWeek = useFreeWeek();
  const onFreeWeek = freeWeek.state === 'active' && !freeWeek.subscribed;
  const trial = trialCopy(freeWeek.state, freeWeek.endsAt);
  const { status: ageStatus, isTeen } = useAgeStatus();
  // One-tap checkout from the phone paywall: ?plan= names the plan already
  // chosen in the app, and the page opens Stripe for it at once instead of
  // asking again. Only a known plan key counts.
  const planParam = searchParams.get('plan');
  const autoPlan: PlanKey | null = PLANS.some(p => p.key === planParam) ? (planParam as PlanKey) : null;
  const [busyPlan, setBusyPlan] = useState<PlanKey | 'portal' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Activation 7.1: after checkout, back to the conversation the daily limit
  // interrupted, where the unsent message is waiting.
  const [limitReturn, setLimitReturn] = useState<string | null>(null);
  useEffect(() => {
    if (status === 'success') setLimitReturn(takeLimitReturn());
  }, [status]);
  // Checkout from the phone app happens in Safari, which has no way back to
  // the app on its own. Read after mount: the cookie is browser-only.
  const [fromApp, setFromApp] = useState(false);
  useEffect(() => { setFromApp(cameFromApp()); }, []);

  // Funnel telemetry: one paywall_viewed per visit, labeled with the gate
  // that sent the user here (upgradeHref) and the tier they held at the time.
  // Returns from Stripe (status=success|cancelled) are not paywall views.
  const viewLoggedRef = useRef(false);
  useEffect(() => {
    if (loading || viewLoggedRef.current || status) return;
    viewLoggedRef.current = true;
    logEvent('paywall_viewed', {
      source: isPaywallSource(srcParam) ? srcParam : 'unknown',
      surface: 'upgrade_page', // the in-thread limit card logs surface: 'limit_card'
      tier_at_view: tier ?? 'free',
    });
  }, [loading, status, srcParam, tier]);
  // A return from Stripe without buying, once per visit (R11).
  const cancelLoggedRef = useRef(false);
  useEffect(() => {
    if (status !== 'cancelled' || cancelLoggedRef.current) return;
    cancelLoggedRef.current = true;
    logEvent('checkout_cancelled', { source });
  }, [status, source]);
  // How the current plan is billed. Only a plan bought through Stripe has a
  // customer for the billing portal; plans granted by Arete (admin roster,
  // grandfathered accounts) have nothing to manage here.
  const [billing, setBilling] = useState<{ source: 'stripe' | 'granted'; until: string | null } | null>(null);

  useEffect(() => {
    if (!isPremium) return;
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from('subscriptions')
        .select('billing_source, stripe_subscription_id, current_period_end')
        .eq('user_id', user.id);
      if (cancelled) return;
      const stripeRow = (data ?? []).find(r => r.billing_source === 'stripe' && r.stripe_subscription_id);
      const grantRow = (data ?? []).find(r => r.billing_source !== 'stripe');
      setBilling(stripeRow
        ? { source: 'stripe', until: null }
        : { source: 'granted', until: grantRow?.current_period_end ?? null });
    })();
    return () => { cancelled = true; };
  }, [isPremium]);

  const startCheckout = async (plan: PlanKey, surface: 'upgrade_page' | 'mobile_one_tap' = 'upgrade_page') => {
    setError(null);
    setBusyPlan(plan);
    // A one-tap arrival already logged its plan tap on the phone paywall.
    if (surface === 'upgrade_page') logEvent('paywall_plan_tapped', { plan, source, surface });
    try {
      // source rides into the Stripe session and subscription metadata, so
      // the trial can be traced back to the gate that produced it (R11).
      const res = await fetch('/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, source }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error ?? 'Checkout failed');
      // Awaited: the full page navigation to Stripe would cancel a pending insert.
      await logEventNow('checkout_opened', { plan, source, surface });
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout failed. Please try again.');
      setBusyPlan(null);
    }
  };

  // One-tap arrival: open Stripe once, for a free member who is signed in and
  // not a teen (age status must have loaded, so a teen never reaches
  // checkout while it is still unknown). Not on a return from Stripe, so a
  // cancelled checkout lands on the plans rather than reopening Stripe. If it
  // fails, the page shows the plans and the error, as for any checkout.
  const autoStartedRef = useRef(false);
  const [autoOpening, setAutoOpening] = useState<PlanKey | null>(null);
  useEffect(() => {
    if (!autoPlan || status || loading || !freeWeek.loaded || (isPremium && !onFreeWeek) || !ageStatus || isTeen || autoStartedRef.current) return;
    autoStartedRef.current = true;
    setAutoOpening(autoPlan);
    // Drop ?plan= from this history entry, so Back from Stripe lands on the
    // plans instead of opening checkout again.
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('plan');
      window.history.replaceState(window.history.state, '', url.toString());
    } catch { /* best effort */ }
    // On success the page navigates to Stripe; on failure startCheckout sets
    // the error, which ends the "Opening checkout" screen below.
    void startCheckout(autoPlan, 'mobile_one_tap');
    // startCheckout is recreated every render; the ref makes this run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlan, status, loading, isPremium, freeWeek.loaded, onFreeWeek, ageStatus, isTeen]);

  const openPortal = async () => {
    setError(null);
    setBusyPlan('portal');
    try {
      const res = await fetch('/api/create-portal', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error ?? 'Could not open billing portal');
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open billing portal.');
      setBusyPlan(null);
    }
  };

  if (loading || (isPremium && !freeWeek.loaded)) {
    return (
      <div className="min-h-screen bg-arete-bg flex items-center justify-center">
        <p className="text-arete-muted">Loading...</p>
      </div>
    );
  }

  // Run B, Part B5: teens never see plans or an upgrade prompt.
  if (isTeen) {
    return (
      <div className="min-h-screen bg-arete-bg p-6 md:p-8">
        <div className="max-w-xl mx-auto">
          <h1 className="text-2xl text-arete-gold font-semibold mb-3">Not available on your account</h1>
          <p className="text-arete-muted mb-6">This part of Arete isn&apos;t part of your account. Everything in your Cabinet is here for you.</p>
          <Link href="/cabinet" className="text-arete-gold underline">Go to your Cabinet</Link>
        </div>
      </div>
    );
  }

  // One-tap arrival on its way to Stripe: say so rather than flash the plans.
  if (autoOpening && !error) {
    const planName = PLANS.find(p => p.key === autoOpening)?.name ?? 'your plan';
    return (
      <div className="min-h-screen bg-arete-bg flex items-center justify-center p-6">
        <p className="text-arete-muted text-center">Opening checkout for {planName}…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-arete-bg p-6 md:p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <button onClick={() => router.back()} className="text-arete-muted hover:text-arete-text">
            ← Back
          </button>
          <div>
            <h1 className="font-serif text-[28px] text-arete-text leading-none tracking-tight">
              Pursue <em className="text-arete-gold not-italic">Arete</em>
            </h1>
            <p className="font-mono text-[12px] text-arete-muted mt-1">
              Unlock the full cabinet and every premium feature
            </p>
            {trial.line && (
              <p className="font-mono text-[12px] text-arete-gold mt-1">
                {trial.line}
              </p>
            )}
          </div>
        </div>

        {status === 'success' && (
          <div className="mb-8 rounded-xl border border-arete-gold/40 bg-arete-surface p-6">
            <p className="text-arete-gold font-semibold mb-1">Welcome to Arete Premium.</p>
            <p className="text-arete-muted text-sm">
              Your subscription is active. It may take a few seconds for your account to
              reflect the change. Refresh if you don&apos;t see it yet.
            </p>
            {fromApp ? (
              <a href={APP_RETURN_URL} className="inline-block mt-4 bg-arete-gold text-arete-bg font-semibold px-6 py-3 rounded-lg hover:opacity-90">
                Back to Arete
              </a>
            ) : limitReturn && (
              <Link href={limitReturn} className="inline-block mt-4 font-semibold text-arete-gold hover:underline">
                Continue your conversation →
              </Link>
            )}
          </div>
        )}
        {status === 'cancelled' && (
          <div className="mb-8 rounded-xl border border-arete-border bg-arete-surface p-6">
            <p className="text-arete-text font-semibold mb-1">Checkout cancelled.</p>
            <p className="text-arete-muted text-sm">
              No charge was made. Whenever you&apos;re ready, the plans below will be waiting.
            </p>
            {fromApp && (
              <a href={APP_RETURN_URL} className="inline-block mt-4 font-semibold text-arete-gold hover:underline">
                Back to Arete
              </a>
            )}
          </div>
        )}
        {error && <p className="text-red-400 text-sm mb-6">{error}</p>}

        {isPremium && !onFreeWeek ? (
          <div className="rounded-xl border border-arete-border bg-arete-surface p-8 max-w-lg">
            <p className="font-mono text-[11px] uppercase tracking-widest text-arete-muted mb-2">
              Current plan
            </p>
            <p className="text-arete-text font-serif text-2xl mb-6">
              {TIER_LABELS[tier] ?? 'Arete Premium'}
            </p>
            {billing?.source === 'granted' ? (
              <p className="text-arete-muted text-sm">
                This plan was granted directly by Arete
                {billing.until
                  ? ` and runs until ${new Date(billing.until).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}.`
                  : '.'}
                {' '}There is no billing to manage.
              </p>
            ) : (
              <>
                <button
                  onClick={openPortal}
                  disabled={busyPlan === 'portal' || billing === null}
                  className="bg-arete-gold text-arete-bg font-semibold px-6 py-3 rounded-lg hover:opacity-90 disabled:opacity-50"
                >
                  {busyPlan === 'portal' ? 'Opening…' : 'Manage subscription'}
                </button>
                <p className="text-arete-muted text-xs mt-4">
                  Change plan, update payment method, or cancel, all from the billing portal.
                </p>
              </>
            )}
          </div>
        ) : (
          <>
          {headerCopy && (
            <div className="mb-6 max-w-2xl">
              <h2 className="font-serif text-2xl text-arete-text leading-tight mb-2">{headerCopy.title}</h2>
              <p className="text-arete-muted text-sm leading-relaxed">{headerCopy.subtitle}</p>
            </div>
          )}
          <div className="mb-8 max-w-2xl rounded-xl border border-arete-border bg-arete-surface p-6">
            <p className="font-mono text-[11px] uppercase tracking-widest text-arete-muted mb-3">
              What Premium is
            </p>
            <ul className="space-y-2">
              {PREMIUM_BENEFITS.map(line => (
                <li key={line} className="flex items-start gap-3 text-arete-text text-sm leading-relaxed">
                  <span className="text-arete-gold text-[9px] mt-[7px]" aria-hidden>◆</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {PLANS.map((plan) => (
              <div
                key={plan.key}
                className={`relative flex flex-col rounded-xl bg-arete-surface p-6 border ${
                  plan.bestValue ? 'border-arete-gold' : 'border-arete-border'
                }`}
              >
                {plan.bestValue && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-arete-gold text-arete-bg font-mono text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full">
                    Best value
                  </span>
                )}
                <p className="text-arete-text font-semibold mb-1">{plan.name}</p>
                <p className="mb-4">
                  <span className="text-arete-gold font-serif text-3xl">{plan.price}</span>
                  <span className="text-arete-muted text-sm">{plan.cadence}</span>
                </p>
                <p className="text-arete-muted text-sm mb-6 flex-1">{plan.blurb}</p>
                <button
                  onClick={() => startCheckout(plan.key)}
                  disabled={busyPlan !== null}
                  className={`w-full font-semibold px-6 py-3 rounded-lg hover:opacity-90 disabled:opacity-50 ${
                    plan.bestValue
                      ? 'bg-arete-gold text-arete-bg'
                      : 'border border-arete-gold text-arete-gold'
                  }`}
                >
                  {busyPlan === plan.key ? 'Redirecting…' : trial.cta}
                </button>
              </div>
            ))}
          </div>
          <p className="text-arete-muted text-xs mt-6 max-w-lg">
            {trial.note}
          </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function UpgradePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-arete-bg flex items-center justify-center">
          <p className="text-arete-muted">Loading...</p>
        </div>
      }
    >
      <UpgradeContent />
    </Suspense>
  );
}
