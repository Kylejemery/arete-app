import { useAgeStatus } from '../hooks/useAgeStatus';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { getLocales } from 'expo-localization';
import { supabase } from '@/lib/supabase';
import { getSubscriptionTier } from '@/lib/db';
import { logEvent } from '@/lib/events';
import { isPaywallSource } from '@/lib/paywall';
import { appleTrialCopy, headerCopyForSource, LIMIT_SOURCES, PREMIUM_BENEFITS, trialCopy } from '@/lib/paywallCopy';
import { useFreeWeek } from '@/lib/freeWeek';
import { refreshTier } from '@/lib/useSubscription';
import { openWebSignedInExternal } from '@/lib/webHandoff';
import {
  buyAppleSubscription,
  getApplePrices,
  isAppleIapAvailable,
  restoreAppleSubscriptions,
  type ApplePlanKey,
  type AppleProductPrice,
} from '@/lib/appleIap';
import { goBack } from '@/lib/navigation';

// External-purchase links are permitted without an entitlement ONLY on the US
// storefront (App Review Guideline 3.1.1a). Elsewhere (incl. EU/DMA terms)
// links, prices, and even naming the purchase site require entitlements and
// commissions — so outside the US the paywall shows features only, with no
// purchase path (the Netflix model). Web-purchased plans still unlock the app.
const IS_US_STOREFRONT = (getLocales()[0]?.regionCode ?? 'US') === 'US';

// ─── App Store purchase first, web checkout beside it ────────────────────────
// App Review rejected 1.4.6 twice under Guideline 3.1.1 (Dec 10 and 11, 2026):
// paid content the app unlocks must also be for sale in the app through
// In-App Purchase. On iOS the plans are App Store auto-renewable
// subscriptions (lib/appleIap.ios.ts, StoreKit 2 through expo-iap; not
// react-native-purchases-ui, which broke the New Architecture build in May
// 2026). The server verifies each purchase and writes the same profiles.tier
// the Stripe webhook writes, so both unlock the same Premium.
//
// On the US storefront the web checkout stays as a second way to pay, opened
// in Safari (external purchase links are permitted there post Epic v. Apple;
// re-check the App Review Guidelines at each submission). Web-purchased plans
// unlock the app everywhere.

const UPGRADE_PATH = '/upgrade';

// What the phone calls each plan, mapped to the plan key /upgrade and
// /api/create-checkout take. Passing it lets the web page go straight to
// Stripe for the plan chosen here instead of asking the member to pick again.
const WEB_PLAN_KEY: Record<string, 'monthly' | 'yearly' | 'pro'> = {
  premium_monthly: 'monthly',
  premium_yearly: 'yearly',
  pro_monthly: 'pro',
};

interface PlanDisplay {
  identifier: string;
  label: string;
  price: string;
  period: string;
  badge: string | null;
  highlighted: boolean;
  description: string;
}

const PLAN_DISPLAY: PlanDisplay[] = [
  {
    identifier: 'premium_monthly',
    label: 'Arete',
    price: '$9.99',
    period: '/mo',
    badge: null,
    highlighted: false,
    description: '50 messages/day · All 23 counselors · Full Academy',
  },
  {
    identifier: 'premium_yearly',
    label: 'Arete Annual',
    price: '$79.99',
    period: '/yr',
    badge: 'BEST VALUE',
    highlighted: true,
    description: '$6.67/mo · Save 33% · Everything in Arete',
  },
  {
    identifier: 'pro_monthly',
    label: 'Arete Pro',
    price: '$19.99',
    period: '/mo',
    badge: 'UNLIMITED',
    highlighted: false,
    description: 'Unlimited messages · Deepest reasoning · Model choice',
  },
];

// The subscription disclosure Apple requires beside an auto-renewable
// subscription (Guideline 3.1.2): Arete has no EULA of its own, so the
// Terms of Use link is Apple's standard licence.
const APPLE_STANDARD_EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

const FEATURES = [
  { label: 'Messages/day',     free: '10',       arete: '50',     pro: 'Unlimited' },
  { label: 'Counselors',       free: '3',        arete: '23',     pro: '23' },
  { label: 'Reasoning depth',  free: 'Standard', arete: 'Deeper', pro: 'Deepest' },
  { label: 'Cabinet sight (screen · sleep · day)', free: '—', arete: '✓', pro: '✓' },
  { label: 'Watchlists & Focus blocking', free: '—', arete: '✓', pro: '✓' },
  { label: 'Custom cabinet',   free: '—',        arete: '✓',      pro: '✓' },
  { label: 'Shared sessions',  free: '—',        arete: '✓',      pro: '✓' },
  { label: 'Weekly insights',  free: 'Preview',  arete: 'Full',   pro: 'Full' },
  { label: 'Academy courses',  free: 'PHIL 701', arete: 'All',    pro: 'All' },
  { label: 'Symposium dialogues/day', free: '5', arete: '50',     pro: 'Unlimited' },
  { label: 'The corpus writes in the margins', free: '—', arete: '✓', pro: '✓' },
];

// Source-specific headline copy lives in lib/paywallCopy.ts (retention plan
// R11), shared with the web /upgrade page: whoever arrives from a tease
// lands on a paywall that speaks to the exact thing they just reached for.

// ─── Component ────────────────────────────────────────────────────────────────

export default function PaywallScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ src?: string; counselor?: string }>();
  const { isTeen } = useAgeStatus();
  // The trial wording follows the member's free Premium week: during it,
  // checkout bills when the week ends; after it, the plan starts right away.
  const freeWeek = useFreeWeek();
  const trial = trialCopy(freeWeek.state, freeWeek.endsAt);
  // A daily limit mid-conversation (activation 7.1): speak to that exact
  // conversation, name the counselor, and say it is kept where it stopped.
  const isLimitSource = LIMIT_SOURCES.has(String(params.src ?? ''));
  const headerCopy = headerCopyForSource(params.src, params.counselor);
  const source: string = isPaywallSource(params.src) ? params.src : 'unknown';
  const loggedRef = useRef(false);
  // The plan the checkout button buys. Annual starts selected, as the best
  // value; tapping a card selects it.
  const [selectedPlan, setSelectedPlan] = useState<string>('premium_yearly');

  // App Store plans, priced in the member's own currency. Null while they
  // load; empty when the App Store has none (a build without the module, or
  // products not yet live), and then the paywall falls back to the web.
  const iapAvailable = isAppleIapAvailable();
  const [applePrices, setApplePrices] = useState<AppleProductPrice[] | null>(iapAvailable ? null : []);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  useEffect(() => {
    if (!iapAvailable) return;
    let cancelled = false;
    getApplePrices().then(prices => {
      if (cancelled) return;
      setApplePrices(prices);
      // If the preselected plan is not on sale in the App Store, select the
      // first one that is.
      setSelectedPlan(current =>
        prices.length > 0 && !prices.some(p => p.plan === current) ? prices[0].plan : current);
    });
    return () => { cancelled = true; };
  }, [iapAvailable]);
  const appleMode = iapAvailable && (applePrices === null || applePrices.length > 0);
  const priceFor = (plan: string) => applePrices?.find(p => p.plan === plan) ?? null;
  // Only plans the App Store actually sells are offered for App Store purchase.
  const visiblePlans = appleMode && applePrices
    ? PLAN_DISPLAY.filter(p => priceFor(p.identifier))
    : PLAN_DISPLAY;
  const introOffer = applePrices?.find(p => p.plan === selectedPlan)?.introOffer ?? null;
  const appleCopy = appleTrialCopy(freeWeek.state, freeWeek.endsAt, introOffer);

  // Funnel telemetry: one row per view, labeled with what triggered it, so we
  // can see which gate actually converts. Fire-and-forget; never blocks UI.
  useEffect(() => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const source = isPaywallSource(params.src) ? params.src : 'unknown';
        const tierAtView = await getSubscriptionTier().catch(() => 'free' as const);
        await supabase.from('paywall_events').insert({
          user_id: user.id,
          source,
          tier_at_view: tierAtView,
        });
        logEvent('paywall_viewed', { source, tier_at_view: tierAtView });
      } catch { /* telemetry is best-effort */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // openWebSignedInExternal hands the app session to the web (no second
  // login) in Safari, never the in-app browser: App Review rejected 1.4.6
  // under Guideline 3.1.1 for checkout inside SFSafariViewController. It
  // resolves when the member comes back to the app; re-read entitlement then
  // so a user who just paid comes back to an unlocked app instead of the same
  // locks.
  // The web page receives the same src, so the paywall_viewed there, the
  // checkout metadata, and the subscription_events row all carry the gate
  // that produced the trial (retention plan R11).
  //
  // One-tap checkout: the chosen plan rides along as ?plan=, and /upgrade
  // opens Stripe for it straight away, so the member never picks it twice.
  const openWebCheckout = async (plan: string) => {
    logEvent('paywall_plan_tapped', { plan, source, surface: 'mobile_paywall' });
    logEvent('checkout_opened', { plan, source, surface: 'mobile_paywall' });
    const query = new URLSearchParams();
    if (isPaywallSource(params.src)) query.set('src', params.src);
    const webPlan = WEB_PLAN_KEY[plan];
    if (webPlan) query.set('plan', webPlan);
    const qs = query.toString();
    const path = qs ? `${UPGRADE_PATH}?${qs}` : UPGRADE_PATH;
    await openWebSignedInExternal(path);
    refreshTier();
    // Back to the conversation the limit interrupted, which resumes with the
    // unsent message in the composer.
    if (isLimitSource) {
      const tierNow = await getSubscriptionTier().catch(() => 'free' as const);
      if (tierNow !== 'free' && router.canGoBack()) router.back();
    }
  };

  const renderPlanCard = (plan: PlanDisplay, price: string) => (
    <TouchableOpacity
      key={plan.identifier}
      style={[styles.planCard, selectedPlan === plan.identifier && styles.planCardHighlighted]}
      onPress={() => setSelectedPlan(plan.identifier)}
      activeOpacity={0.8}
      accessibilityRole="radio"
      accessibilityState={{ selected: selectedPlan === plan.identifier }}
    >
      {plan.badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{plan.badge}</Text>
        </View>
      )}

      <View style={styles.planRow}>
        <View style={styles.planInfo}>
          <Text style={styles.planLabel}>{plan.label}</Text>
          <Text style={styles.planDescription}>{plan.description}</Text>
        </View>

        <View style={styles.planPriceBlock}>
          <Text style={styles.planPrice}>{price}</Text>
          <Text style={styles.planPeriod}>{plan.period}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  // Title, length and price of the plan being bought, for the disclosure.
  const selectedPlanLegal = () => {
    const plan = PLAN_DISPLAY.find(p => p.identifier === selectedPlan);
    const price = priceFor(selectedPlan)?.displayPrice;
    if (!plan || !price) return '';
    const length = plan.period === '/yr' ? 'year' : 'month';
    return `${plan.label} is an auto-renewing subscription of one ${length} for ${price} per ${length}.`;
  };

  // After Premium unlocks: back to wherever the paywall was opened from (a
  // limit resumes its conversation with the unsent message in the composer).
  const leaveUnlocked = (tier: string) => {
    Alert.alert(
      tier === 'pro' ? 'Welcome to Arete Pro' : 'Welcome to Arete Premium',
      'Your whole Cabinet is open to you.',
      [{ text: 'Continue', onPress: () => { if (router.canGoBack()) router.back(); } }],
    );
  };

  const buyInApp = async (plan: string) => {
    if (busy) return;
    logEvent('paywall_plan_tapped', { plan, source, surface: 'mobile_paywall_iap' });
    logEvent('apple_purchase_started', { plan, source });
    setBusy('buy');
    try {
      const outcome = await buyAppleSubscription(plan as ApplePlanKey);
      switch (outcome.kind) {
        case 'unlocked':
          leaveUnlocked(outcome.tier);
          break;
        case 'cancelled':
          logEvent('apple_purchase_cancelled', { plan, source });
          break;
        case 'pending':
          Alert.alert('Waiting for approval', 'The App Store is waiting for this purchase to be approved. Premium unlocks as soon as it is.');
          break;
        case 'linked_to_other_account':
          Alert.alert('Already in use', 'This Apple ID’s Arete subscription belongs to a different Arete account. Sign in to that account to use it.');
          break;
        case 'unavailable':
          Alert.alert('Not available', 'App Store purchases are not available on this device right now.');
          break;
        case 'error':
          Alert.alert('Purchase not finished', outcome.message);
          break;
      }
    } finally {
      setBusy(null);
    }
  };

  const restoreInApp = async () => {
    if (busy) return;
    setBusy('restore');
    try {
      const outcome = await restoreAppleSubscriptions();
      switch (outcome.kind) {
        case 'restored':
          leaveUnlocked(outcome.tier);
          break;
        case 'nothing_to_restore':
          Alert.alert('Nothing to restore', 'There is no active Arete subscription on this Apple ID. If you subscribed on the web, sign in with that account and Premium unlocks by itself.');
          break;
        case 'linked_to_other_account':
          Alert.alert('Already in use', 'This Apple ID’s Arete subscription belongs to a different Arete account. Sign in to that account to use it.');
          break;
        case 'unavailable':
          Alert.alert('Not available', 'App Store purchases are not available on this device right now.');
          break;
        case 'error':
          Alert.alert('Restore not finished', outcome.message);
          break;
      }
    } finally {
      setBusy(null);
    }
  };

  // Run B, Part B5: teens never see a paywall or upgrade prompt. Any gate
  // that routes here gets a neutral screen with no plans and no Premium.
  if (isTeen) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 48, paddingHorizontal: 28 }]}>
        <Text style={styles.title}>Not available on your account</Text>
        <Text style={[styles.subtitle, { marginTop: 12 }]}>This part of Arete isn&apos;t part of your account. Everything in your Cabinet is here for you.</Text>
        <TouchableOpacity onPress={() => goBack()} style={{ marginTop: 28 }}>
          <Text style={{ color: '#c9a84c', fontSize: 16, fontWeight: '600' }}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Dismiss button */}
      <TouchableOpacity
        style={styles.dismissButton}
        onPress={() => goBack()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      >
        <Ionicons name="close" size={22} color="#8A9BB0" />
      </TouchableOpacity>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* One readable column: full width on a phone, centred on an iPad
            (App Review tests on iPad Air). */}
        <View style={styles.column}>
        {/* Header — tailored to the tease that brought the user here */}
        <View style={styles.header}>
          <Text style={styles.eyebrow}>Arete</Text>
          <Text style={styles.title}>
            {headerCopy?.title ?? 'Unlock Your Cabinet'}
          </Text>
          <Text style={styles.subtitle}>
            {headerCopy?.subtitle ??
              'More counselors. More conversations.\nThe discipline to actually use them.'}
          </Text>
          {appleMode ? (
            appleCopy.line && <Text style={styles.trialLine}>{appleCopy.line}</Text>
          ) : (
            IS_US_STOREFRONT && trial.line && <Text style={styles.trialLine}>{trial.line}</Text>
          )}
        </View>

        {/* What Premium is, in outcomes (retention plan R11) */}
        <View style={styles.benefits}>
          {PREMIUM_BENEFITS.map(line => (
            <View key={line} style={styles.benefitRow}>
              <Text style={styles.benefitBullet}>◆</Text>
              <Text style={styles.benefitText}>{line}</Text>
            </View>
          ))}
        </View>

        {/* Feature comparison table */}
        <View style={styles.tableContainer}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableCell, styles.tableLabel]} />
            <Text style={[styles.tableCell, styles.tableColHeader]}>Free</Text>
            <Text style={[styles.tableCell, styles.tableColHeader]}>Arete</Text>
            <Text style={[styles.tableCell, styles.tableColHeader, styles.tableColGold]}>Pro</Text>
          </View>
          {FEATURES.map((row, i) => (
            <View key={row.label} style={[styles.tableRow, i % 2 === 0 && styles.tableRowAlt]}>
              <Text style={[styles.tableCell, styles.tableLabel]}>{row.label}</Text>
              <Text style={[styles.tableCell, styles.tableValue]}>{row.free}</Text>
              <Text style={[styles.tableCell, styles.tableValue]}>{row.arete}</Text>
              <Text style={[styles.tableCell, styles.tableValue, styles.tableColGold]}>{row.pro}</Text>
            </View>
          ))}
        </View>

        {/* Plans. On iOS they are App Store subscriptions; elsewhere, and on
            the US storefront as a second way to pay, the web checkout. */}
        {appleMode ? (
          applePrices === null ? (
            <ActivityIndicator color={GOLD} style={{ marginVertical: 28 }} />
          ) : (
          <>
          <View style={styles.plansContainer}>
            {visiblePlans.map(plan => renderPlanCard(plan, priceFor(plan.identifier)?.displayPrice ?? plan.price))}
          </View>

          <TouchableOpacity
            style={[styles.subscribeButton, busy && styles.subscribeButtonBusy]}
            onPress={() => buyInApp(selectedPlan)}
            activeOpacity={0.85}
            disabled={!!busy}
            accessibilityRole="button"
          >
            {busy === 'buy'
              ? <ActivityIndicator color={NAVY} />
              : <Text style={styles.subscribeButtonText}>{appleCopy.cta}</Text>}
          </TouchableOpacity>

          <Text style={styles.syncNote}>{appleCopy.note}</Text>

          <TouchableOpacity onPress={restoreInApp} disabled={!!busy} style={styles.restoreButton} accessibilityRole="button">
            {busy === 'restore'
              ? <ActivityIndicator color={MUTED} />
              : <Text style={styles.restoreText}>Restore Purchases</Text>}
          </TouchableOpacity>

          {IS_US_STOREFRONT && (
            <TouchableOpacity onPress={() => openWebCheckout(selectedPlan)} disabled={!!busy} style={styles.webLink} accessibilityRole="link">
              <Text style={styles.webLinkText}>Or subscribe on the web at pursuearete.com</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.legal}>
            {selectedPlanLegal()}
            {' '}Payment is charged to your Apple Account when you confirm the purchase. The
            subscription renews automatically unless it is cancelled at least 24 hours before the
            end of the current period, and the renewal is charged in the 24 hours before then.
            Manage or cancel it in your App Store account settings.
          </Text>
          <View style={styles.legalLinks}>
            <Text style={styles.legalLink} onPress={() => Linking.openURL(APPLE_STANDARD_EULA)} accessibilityRole="link">
              Terms of Use
            </Text>
            <Text style={styles.legal}>  ·  </Text>
            <Text style={styles.legalLink} onPress={() => router.push('/privacy' as any)} accessibilityRole="link">
              Privacy Policy
            </Text>
          </View>
          </>
          )
        ) : !IS_US_STOREFRONT ? (
          <Text style={styles.syncNote}>
            In-app upgrades aren&apos;t available on this device right now. If your Arete account
            has an active plan, Premium unlocks here automatically.
          </Text>
        ) : (
        <>
        <View style={styles.plansContainer}>
          {PLAN_DISPLAY.map(plan => renderPlanCard(plan, plan.price))}
        </View>

        {/* CTA: opens the web checkout for the selected plan */}
        <TouchableOpacity style={styles.subscribeButton} onPress={() => openWebCheckout(selectedPlan)} activeOpacity={0.85}>
          <Text style={styles.subscribeButtonText}>{trial.cta}</Text>
        </TouchableOpacity>

        <Text style={styles.syncNote}>
          Checkout opens at pursuearete.com, and your subscription unlocks this app automatically.{'\n'}
          {trial.note}
        </Text>

        <Text style={styles.legal}>
          Subscriptions auto-renew. Manage or cancel anytime from your account on the web.
        </Text>
        </>
        )}
        </View>
      </ScrollView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const NAVY   = '#0A1628';
const GOLD   = '#C9A84C';
const SURFACE = '#0F1E38';
const BORDER  = '#1E3050';
const MUTED   = '#8A9BB0';
const TEXT    = '#E8EDF5';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: NAVY,
  },
  dismissButton: {
    position: 'absolute',
    top: 56,
    right: 20,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: SURFACE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  column: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: 28,
    marginTop: 12,
  },
  eyebrow: {
    color: GOLD,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  title: {
    color: TEXT,
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
    letterSpacing: 0.3,
  },
  subtitle: {
    color: MUTED,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  trialLine: {
    color: '#c9a84c',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },

  // Benefits
  benefits: {
    marginBottom: 22,
    gap: 8,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  benefitBullet: {
    color: GOLD,
    fontSize: 9,
    marginTop: 5,
  },
  benefitText: {
    flex: 1,
    color: TEXT,
    fontSize: 14,
    lineHeight: 20,
  },

  // Table
  tableContainer: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
    marginBottom: 24,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: SURFACE,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  tableRowAlt: {
    backgroundColor: '#0D1A30',
  },
  tableCell: {
    flex: 1,
    fontSize: 12,
    color: TEXT,
    textAlign: 'center',
  },
  tableLabel: {
    textAlign: 'left',
    color: MUTED,
    flex: 1.4,
  },
  tableColHeader: {
    color: MUTED,
    fontWeight: '600',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tableColGold: {
    color: GOLD,
  },
  tableValue: {
    color: TEXT,
    fontSize: 12,
  },

  // Plans
  plansContainer: {
    gap: 10,
    marginBottom: 20,
  },
  planCard: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    backgroundColor: SURFACE,
    padding: 16,
  },
  planCardHighlighted: {
    borderColor: GOLD + '55',
    backgroundColor: '#0F1E38',
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: GOLD,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginBottom: 10,
  },
  badgeText: {
    color: NAVY,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  planInfo: {
    flex: 1,
  },
  planLabel: {
    color: TEXT,
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  planDescription: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 17,
  },
  planPriceBlock: {
    alignItems: 'flex-end',
  },
  planPrice: {
    color: TEXT,
    fontSize: 17,
    fontWeight: '700',
  },
  planPeriod: {
    color: MUTED,
    fontSize: 11,
  },

  // Subscribe button
  subscribeButton: {
    backgroundColor: GOLD,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  subscribeButtonBusy: {
    opacity: 0.7,
  },
  restoreButton: {
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 6,
  },
  restoreText: {
    color: TEXT,
    fontSize: 14,
    fontWeight: '600',
  },
  webLink: {
    alignItems: 'center',
    paddingVertical: 8,
    marginBottom: 14,
  },
  webLinkText: {
    color: MUTED,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  legalLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 8,
  },
  legalLink: {
    color: MUTED,
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  subscribeButtonText: {
    color: NAVY,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  // Web sync note
  syncNote: {
    color: MUTED,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },

  // Legal
  legal: {
    color: '#4A5A70',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
});
