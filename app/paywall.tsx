import { useAgeStatus } from '../hooks/useAgeStatus';
import {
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
import { headerCopyForSource, LIMIT_SOURCES, PREMIUM_BENEFITS, trialCopy } from '@/lib/paywallCopy';
import { useFreeWeek } from '@/lib/freeWeek';
import { refreshTier } from '@/lib/useSubscription';
import { openWebSignedInExternal } from '@/lib/webHandoff';

// External-purchase links are permitted without an entitlement ONLY on the US
// storefront (App Review Guideline 3.1.1a). Elsewhere (incl. EU/DMA terms)
// links, prices, and even naming the purchase site require entitlements and
// commissions — so outside the US the paywall shows features only, with no
// purchase path (the Netflix model). Web-purchased plans still unlock the app.
const IS_US_STOREFRONT = (getLocales()[0]?.regionCode ?? 'US') === 'US';

// ─── Web checkout, not IAP ────────────────────────────────────────────────────
// Subscriptions are purchased on the web (Stripe) and unlock the app through
// Supabase: the Stripe webhook writes profiles.tier, and useSubscription
// re-reads it when the app foregrounds — so returning from Safari after
// paying updates entitlement automatically. There is deliberately no IAP in
// this app; do not reintroduce react-native-purchases-ui (it broke the New
// Architecture build in May 2026). External-purchase links are permitted on
// the US storefront post Epic v. Apple — re-check the current App Review
// Guidelines at each submission.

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

  // Run B, Part B5: teens never see a paywall or upgrade prompt. Any gate
  // that routes here gets a neutral screen with no plans and no Premium.
  if (isTeen) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 48, paddingHorizontal: 28 }]}>
        <Text style={styles.title}>Not available on your account</Text>
        <Text style={[styles.subtitle, { marginTop: 12 }]}>This part of Arete isn&apos;t part of your account. Everything in your Cabinet is here for you.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 28 }}>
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
        onPress={() => router.back()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      >
        <Ionicons name="close" size={22} color="#8A9BB0" />
      </TouchableOpacity>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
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
          {IS_US_STOREFRONT && trial.line && (
            <Text style={styles.trialLine}>{trial.line}</Text>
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

        {/* Plan cards — informational; purchase happens on the web */}
        {!IS_US_STOREFRONT ? (
          <Text style={styles.syncNote}>
            In-app upgrades aren&apos;t available in your region. If your Arete account
            has an active plan, Premium unlocks here automatically.
          </Text>
        ) : (
        <>
        <View style={styles.plansContainer}>
          {PLAN_DISPLAY.map(plan => (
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
                  <Text style={styles.planPrice}>{plan.price}</Text>
                  <Text style={styles.planPeriod}>{plan.period}</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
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
