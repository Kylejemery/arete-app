'use client';

import { supabase } from '@/lib/supabase';

// Headers for a call from the browser to the Railway server's Academy model
// routes (/api/academy/seminar, /api/academy/agent). Those routes answer
// signed-in members only and read who is calling from this bearer token,
// not from a user id in the body (server/lib/academy-guard.js).
export async function backendHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
  } catch {
    // No session: the server answers 401 and the page shows its usual error.
  }
  return headers;
}
