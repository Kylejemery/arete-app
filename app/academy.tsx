import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { ACADEMY_ORIGIN, getAcademyPlace, placeFromUrl, saveAcademyPlace } from '@/lib/academyResume';
import { paywallRoute } from '@/lib/paywall';
import { useSubscription } from '@/lib/useSubscription';
import { signedInUrl } from '@/lib/webHandoff';
import { openManageSubscription } from '@/lib/manageSubscription';
import { goBack } from '@/lib/navigation';

// Tells the Academy it is inside the app (academy/web/src/lib/inApp.ts reads
// it). Keep the two identical.
const IN_APP_UA_MARK = 'AreteApp';

// Stripe's hosted checkout and billing portal never open inside the app:
// purchases here follow App Review Guideline 3.1.1, and the app's paywall
// decides by storefront what it may show. The Academy hides its own Stripe
// buttons in the app; this catches anything that still navigates there.
const STRIPE_HOSTS = new Set(['checkout.stripe.com', 'billing.stripe.com']);

// A page the native Academy screens (app/courses/*) ask to open, e.g. a
// session's quiz: /dashboard/courses/phil-702?session=3. Only Academy
// dashboard paths are accepted; anything else falls back to the resume place.
function requestedPath(raw: unknown): string | null {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== 'string') return null;
    return /^\/dashboard\/[A-Za-z0-9/_-]*(\?[A-Za-z0-9=&_-]*)?$/.test(value) ? value : null;
}

// Counselors an Academy page may open a chat with (see onMessage).
const CABINET_FROM_ACADEMY = new Set(['marcus']);

function hostOf(url: string): string | null {
    try { return new URL(url).host; } catch { return null; }
}

/**
 * The Academy, inside the app: a WebView over academy.pursuearete.com with
 * native chrome. The Academy shares the app's Supabase project, so the first
 * load goes through a one-time sign-in link (lib/webHandoff) and the student
 * lands on the dashboard already signed in; sharedCookiesEnabled keeps that
 * web session across visits. In-page history gets its own back button.
 *
 * It reopens on the last Academy page the student was on (lib/academyResume),
 * and every upgrade or manage-subscription control in the Academy hands off
 * to the app's own paywall or subscription page instead of Stripe.
 */
export default function AcademyScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ path?: string }>();
    const askedPath = requestedPath(params.path);
    const webRef = useRef<WebView>(null);
    const [loading, setLoading] = useState(true);
    const [canGoBack, setCanGoBack] = useState(false);
    const [startUrl, setStartUrl] = useState<string | null>(null);
    const { tier } = useSubscription();

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const place = askedPath ? null : await getAcademyPlace();
            const url = await signedInUrl('academy', askedPath ?? place?.path ?? '/dashboard');
            if (!cancelled) setStartUrl(url);
        })();
        return () => { cancelled = true; };
    }, [askedPath]);

    // Free members see the app's paywall; paid members manage their plan the
    // way Settings does: the App Store for an App Store plan, else the web.
    const openSubscription = useCallback(() => {
        if (tier === 'free') {
            router.push(paywallRoute('academy_upgrade'));
        } else {
            openManageSubscription();
        }
    }, [router, tier]);

    const onNavigationStateChange = useCallback((nav: WebViewNavigation) => {
        setCanGoBack(nav.canGoBack);
        if (nav.loading) return;
        const place = placeFromUrl(nav.url);
        if (place) saveAcademyPlace(place);
    }, []);

    const onMessage = useCallback((event: WebViewMessageEvent) => {
        // Only the Academy's own pages may ask for anything.
        if (!event.nativeEvent.url?.startsWith(`${ACADEMY_ORIGIN}/`)) return;
        let message: { type?: unknown; counselor?: unknown; question?: unknown } | null = null;
        try { message = JSON.parse(event.nativeEvent.data); } catch { return; }
        if (message?.type === 'open-subscription') openSubscription();
        // "How Stoic is your week?" (academy /dashboard/stoic-week) asks the
        // result's Cabinet question. Only counselors listed here, and only a
        // short plain question, are accepted.
        if (message?.type === 'open-cabinet') {
            const counselor = typeof message.counselor === 'string' ? message.counselor : '';
            const question = typeof message.question === 'string' ? message.question.trim() : '';
            if (CABINET_FROM_ACADEMY.has(counselor) && question && question.length <= 200) {
                router.push({ pathname: '/counselor-chat', params: { id: counselor, initialMessage: question } } as any);
            }
        }
    }, [openSubscription, router]);

    const onShouldStartLoadWithRequest = useCallback((req: ShouldStartLoadRequest) => {
        const host = hostOf(req.url);
        if (host && STRIPE_HOSTS.has(host)) {
            openSubscription();
            return false;
        }
        return true;
    }, [openSubscription]);

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => goBack()} style={styles.headerButton} hitSlop={8}>
                    <Ionicons name="close" size={22} color="#c9a84c" />
                </TouchableOpacity>
                <View style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={styles.headerTitle}>Arete Academy</Text>
                </View>
                <TouchableOpacity
                    onPress={() => webRef.current?.goBack()}
                    style={[styles.headerButton, !canGoBack && { opacity: 0.3 }]}
                    disabled={!canGoBack}
                    hitSlop={8}
                >
                    <Ionicons name="arrow-back" size={20} color="#c9a84c" />
                </TouchableOpacity>
            </View>

            {startUrl ? (
            <WebView
                ref={webRef}
                source={{ uri: startUrl }}
                style={styles.web}
                sharedCookiesEnabled
                applicationNameForUserAgent={IN_APP_UA_MARK}
                onMessage={onMessage}
                onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
                onLoadStart={() => setLoading(true)}
                onLoadEnd={() => setLoading(false)}
                onNavigationStateChange={onNavigationStateChange}
                allowsBackForwardNavigationGestures
                startInLoadingState
                renderLoading={() => (
                    <View style={styles.loadingOverlay}>
                        <ActivityIndicator size="large" color="#c9a84c" />
                        <Text style={styles.loadingText}>Entering the Academy…</Text>
                    </View>
                )}
            />
            ) : (
                <View style={[styles.web, styles.loadingOverlay]}>
                    <ActivityIndicator size="large" color="#c9a84c" />
                    <Text style={styles.loadingText}>Entering the Academy…</Text>
                </View>
            )}

            {loading && (
                <View style={styles.loadingBar}>
                    <ActivityIndicator size="small" color="#c9a84c" />
                </View>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#1a1a2e' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#2a2a3e',
        backgroundColor: '#1a1a2e',
    },
    headerButton: { padding: 6 },
    headerTitle: { color: '#e0d5b5', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
    web: { flex: 1, backgroundColor: '#1a1a2e' },
    loadingOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#1a1a2e',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    loadingText: { color: '#888', fontSize: 14, fontStyle: 'italic' },
    loadingBar: {
        position: 'absolute',
        top: 60,
        right: 16,
    },
});
