import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabaseServer'
import { FROM_APP_COOKIE, FROM_APP_MAX_AGE } from '@/lib/fromApp'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Mobile → web session handoff, step 2 of 2 (see /api/auth/handoff).
//
// The app opens this URL in the in-app browser. We verify the one-time
// magic-link token hash through the cookie-backed server client, which
// writes the session cookies the rest of the web app reads, then redirect
// to the requested page. A bad, reused, or expired hash falls back to the
// normal login screen with the destination preserved, so the worst case is
// exactly what happened before this route existed.

// Only the phone app opens this route, so mark the browser as one that came
// from the app. The upgrade page uses it to offer a way back after checkout
// in Safari (see lib/fromApp.ts).
function markFromApp(res: NextResponse): NextResponse {
  res.cookies.set(FROM_APP_COOKIE, '1', {
    path: '/',
    maxAge: FROM_APP_MAX_AGE,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
  return res
}

function safeNextPath(raw: string | null): string {
  if (!raw) return '/upgrade'
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/upgrade'
  return raw
}

export async function GET(req: NextRequest) {
  const tokenHash = req.nextUrl.searchParams.get('token_hash')
  const next = safeNextPath(req.nextUrl.searchParams.get('next'))

  const loginUrl = new URL('/login', req.url)
  loginUrl.searchParams.set('redirectTo', next)

  if (!tokenHash) {
    return markFromApp(NextResponse.redirect(loginUrl))
  }

  try {
    const supabase = await createSupabaseServerClient()
    const { error } = await supabase.auth.verifyOtp({
      type: 'magiclink',
      token_hash: tokenHash,
    })
    if (error) {
      console.error('[/auth/handoff] verifyOtp failed:', error.message)
      return markFromApp(NextResponse.redirect(loginUrl))
    }
    return markFromApp(NextResponse.redirect(new URL(next, req.url)))
  } catch (error) {
    console.error('[/auth/handoff]', error)
    return markFromApp(NextResponse.redirect(loginUrl))
  }
}
