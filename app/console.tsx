import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { ACADEMY_ORIGIN } from '@/lib/academyResume';
import { hasConsoleAccess } from '@/lib/adminConsole';
import { signedInUrl } from '@/lib/webHandoff';
import { goBack } from '@/lib/navigation';

/**
 * The academy admin console (academy.pursuearete.com/admin), inside the app,
 * for the one account it belongs to. Settings shows the row only when
 * lib/adminConsole says yes, and this screen asks again before it loads, so a
 * deep link opens nothing for anyone else. The console is also gated on the
 * web side (middleware and every /api/admin route check ADMIN_EMAIL).
 *
 * Like app/academy.tsx, the first load goes through a one-time sign-in link
 * (lib/webHandoff) so the console opens already signed in. Links that leave
 * the academy open in the phone's browser instead of inside the console.
 */
export default function ConsoleScreen() {
    const webRef = useRef<WebView>(null);
    const [startUrl, setStartUrl] = useState<string | null>(null);
    const [denied, setDenied] = useState(false);
    const [loading, setLoading] = useState(true);
    const [canGoBack, setCanGoBack] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (!(await hasConsoleAccess())) {
                if (!cancelled) setDenied(true);
                return;
            }
            const url = await signedInUrl('academy', '/admin');
            if (!cancelled) setStartUrl(url);
        })();
        return () => { cancelled = true; };
    }, []);

    const onShouldStartLoadWithRequest = (req: ShouldStartLoadRequest) => {
        if (req.url.startsWith(`${ACADEMY_ORIGIN}/`) || req.url === ACADEMY_ORIGIN) return true;
        // Frames inside a console page may load anything; a page change that
        // would leave the academy opens in the phone's browser instead.
        if (req.isTopFrame === false) return true;
        if (/^https?:/.test(req.url)) Linking.openURL(req.url).catch(() => {});
        return false;
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => goBack()} style={styles.headerButton} hitSlop={8} accessibilityLabel="Close">
                    <Ionicons name="close" size={22} color="#c9a84c" />
                </TouchableOpacity>
                <View style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={styles.headerTitle}>Admin Console</Text>
                </View>
                <TouchableOpacity
                    onPress={() => webRef.current?.goBack()}
                    style={[styles.headerButton, !canGoBack && { opacity: 0.3 }]}
                    disabled={!canGoBack}
                    hitSlop={8}
                    accessibilityLabel="Back"
                >
                    <Ionicons name="arrow-back" size={20} color="#c9a84c" />
                </TouchableOpacity>
            </View>

            {denied ? (
                <View style={[styles.web, styles.center]}>
                    <Text style={styles.muted}>The console isn't available for this account.</Text>
                </View>
            ) : startUrl ? (
                <WebView
                    ref={webRef}
                    source={{ uri: startUrl }}
                    style={styles.web}
                    sharedCookiesEnabled
                    onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
                    onLoadStart={() => setLoading(true)}
                    onLoadEnd={() => setLoading(false)}
                    onNavigationStateChange={(nav: WebViewNavigation) => setCanGoBack(nav.canGoBack)}
                    allowsBackForwardNavigationGestures
                    startInLoadingState
                    renderLoading={() => (
                        <View style={[styles.overlay, styles.center]}>
                            <ActivityIndicator size="large" color="#c9a84c" />
                        </View>
                    )}
                />
            ) : (
                <View style={[styles.web, styles.center]}>
                    <ActivityIndicator size="large" color="#c9a84c" />
                </View>
            )}

            {loading && startUrl && (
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
    center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#1a1a2e' },
    muted: { color: '#888', fontSize: 14, textAlign: 'center' },
    loadingBar: { position: 'absolute', top: 60, right: 16 },
});
