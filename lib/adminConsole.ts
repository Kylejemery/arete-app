import { supabase } from '@/lib/supabase';
import { ACADEMY_ORIGIN } from '@/lib/academyResume';

// ─── The admin console, from the phone ───────────────────────────────────────
// The academy's admin console (academy.pursuearete.com/admin) belongs to one
// account. The academy decides who that is (ADMIN_EMAIL, server side) and the
// app only asks: GET /api/app/console with the member's token. Any failure
// (offline, signed out, old academy deploy) answers no, so the Settings row
// simply stays hidden. The console itself is still gated by the web session,
// so this answer only decides whether the row is shown.

let cached: { userId: string; ok: boolean } | null = null;

export async function hasConsoleAccess(): Promise<boolean> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!session?.access_token || !userId) return false;
    if (cached?.userId === userId) return cached.ok;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(`${ACADEMY_ORIGIN}/api/app/console`, {
        headers: { Authorization: `Bearer ${session.access_token}`, Accept: 'application/json' },
        signal: controller.signal,
      });
      const body = await res.json().catch(() => ({}));
      const ok = res.ok && body?.console === true;
      // Only a definite answer is remembered; a network failure asks again next time.
      cached = { userId, ok };
      return ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}
