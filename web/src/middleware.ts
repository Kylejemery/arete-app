import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Public routes that don't require auth
  const publicRoutes = ['/login', '/privacy', '/reset-password']
  if (publicRoutes.includes(pathname)) {
    return NextResponse.next()
  }

  // Routes that carry their own authentication and must never be cookie-auth
  // redirected: Stripe calls the webhook server-to-server (signature
  // verification is its authentication), and the mobile app calls
  // delete-account with a Supabase Bearer JWT the route verifies itself —
  // a 307 to /login here hands the app an HTML page instead of JSON.
  // /api/auth/handoff is the mobile app trading its Bearer JWT for a one-time
  // web sign-in link, and /auth/handoff is where that link creates the cookie
  // session — by definition neither has a session yet. Apple posts App Store
  // Server Notifications server-to-server (its signed payload is the
  // authentication), and the app verifies purchases with its Bearer JWT.
  if (
    pathname === '/api/stripe-webhook' ||
    pathname === '/api/apple/notifications' ||
    pathname === '/api/apple/verify' ||
    pathname === '/api/delete-account' ||
    pathname === '/api/auth/handoff' ||
    pathname === '/auth/handoff'
  ) {
    return NextResponse.next()
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  // If Supabase is not configured, allow all routes (dev mode)
  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next()
  }

  let response = NextResponse.next({ request })

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
      },
    },
  })

  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    const loginUrl = new URL('/login', request.url)
    // Keep the query string so token-carrying links (/join?token=...) survive
    // the trip through the login screen.
    loginUrl.searchParams.set('redirectTo', pathname + request.nextUrl.search)
    return NextResponse.redirect(loginUrl)
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
