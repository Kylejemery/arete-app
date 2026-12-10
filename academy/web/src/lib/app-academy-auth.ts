import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeTier, type AreteTier } from '@/lib/tier';

// Authentication for /api/app/* — the Arete phone app's calls to the Academy.
//
// The app holds a Supabase session in device storage, not a browser cookie,
// so it sends its access token as a bearer token. These routes are listed as
// public in middleware.ts (which would otherwise redirect a cookie-less
// request to /login) and every one of them must call appCaller() first.
//
// The client returned here acts as the member (anon key plus their token), so
// row-level security applies to every read it makes. No service role.

export interface AppCaller {
  userId: string;
  /** The member's access token, forwarded to the Railway model routes, which check it themselves. */
  token: string;
  tier: AreteTier;
  isPremium: boolean;
  isAdmin: boolean;
  db: SupabaseClient;
}

export class AppAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function appCaller(request: Request): Promise<AppCaller> {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new AppAuthError(401, 'Sign in to open the Academy.');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new AppAuthError(500, 'The Academy is not configured.');

  const db = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) throw new AppAuthError(401, 'Your session has expired. Sign in again.');

  const { data: profile } = await db
    .from('profiles')
    .select('tier, is_premium, is_admin')
    .eq('id', user.id)
    .maybeSingle();
  const tier = normalizeTier(profile?.tier, profile?.is_premium);
  return { userId: user.id, token, tier, isPremium: tier !== 'free', isAdmin: profile?.is_admin === true, db };
}

export function appError(err: unknown): Response {
  if (err instanceof AppAuthError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error('[api/app/academy]', err);
  return Response.json({ error: 'The Academy could not be reached.' }, { status: 500 });
}
