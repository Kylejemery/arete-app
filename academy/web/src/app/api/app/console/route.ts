import { createClient } from '@supabase/supabase-js';

// GET /api/app/console — may this phone app user open the admin console?
//
// The console (/admin and every /api/admin/* route) belongs to one account:
// the signed-in user whose email is ADMIN_EMAIL (middleware.ts and each admin
// route check it server-side). The phone app asks here, with its bearer token,
// before it shows its Admin Console row, so the app applies exactly the same
// rule and never learns or stores the admin email itself.
//
// This only decides whether a row is shown. The console itself stays gated by
// the web session check, so a forged "yes" opens nothing.
//
// Fails closed: no token, an expired one, or a missing ADMIN_EMAIL all answer
// { console: false }.

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!token || !url || !anonKey || !adminEmail) {
    return Response.json({ console: false }, { status: token ? 200 : 401 });
  }

  const db = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return Response.json({ console: false }, { status: 401 });

  return Response.json({ console: !!user.email && user.email === adminEmail });
}
