import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import { useEffect } from 'react';
import PendingInviteModal from '../../components/PendingInviteModal';
import { wasLaunchedFromNotification } from '@/lib/launchIntent';
import { shouldStayHomeForYesterday } from '@/lib/yesterday';

function getRoutineTab(): string | null {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return '/morning';
  if (hour >= 17) return '/evening';
  return null;
}

// Once per launch of the app, not once per mount of this layout. The tabs can
// be mounted again later in the same launch (after signing in, or when a screen
// sends the member to a tab), and the redirect must never fire then: it used
// to turn a press of a back button into a jump to Morning or Evening.
let routineRedirectDone = false;

export default function TabsLayout() {
  const router = useRouter();

  // Time-of-day routine redirect. It must not fire when the app was opened
  // from a notification: the tap handler in app/_layout.tsx is routing to
  // the Cabinet or the Dispatch reader, and this redirect used to win the
  // race and dump the user on Morning or Evening instead.
  useEffect(() => {
    if (routineRedirectDone) return;
    routineRedirectDone = true;
    const target = getRoutineTab();
    if (!target) return;
    let cancelled = false;
    // R8: on the first open of a day when a Yesterday card is waiting, stay
    // on Home so the user actually sees it; later opens redirect as before.
    Promise.all([wasLaunchedFromNotification(), shouldStayHomeForYesterday()])
      .then(([fromNotification, stayHome]) => {
        if (cancelled || fromNotification || stayHome) return;
        router.navigate(target as any);
      })
      .catch(() => {
        if (!cancelled) router.navigate(target as any);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
    <PendingInviteModal />
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#c9a84c',
        tabBarInactiveTintColor: 'gray',
        tabBarStyle: {
          backgroundColor: '#1a1a2e',
          borderTopWidth: 0,
          elevation: 10,
          paddingBottom: 5,
          height: 60,
        },
        headerShown: false,
        animation: 'none',
        lazy: false,
        sceneContainerStyle: { backgroundColor: '#1a1a2e' },
        contentStyle: { backgroundColor: '#1a1a2e' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="morning"
        options={{
          title: 'Morning',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sunny-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="evening"
        options={{
          title: 'Evening',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="moon-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="cabinet"
        options={{
          title: 'Cabinet',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="mic-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: 'Journal',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="timer"
        options={{
          title: 'Focus',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="library-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="scrolls"
        options={{
          title: 'Scrolls',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="newspaper-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Progress',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="trophy-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
    </>
  );
}
