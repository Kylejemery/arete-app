import type { Metadata } from 'next'
import Link from 'next/link'
import StoicWeek from '@/components/stoic-week/StoicWeek'

// The public door to the Stoic life assessment: eighteen scenes, no account,
// answers kept in the visitor's browser. Listed in middleware's PUBLIC_ROUTES
// so it can be linked from the Substack and shared. The full 27, saved with a
// 30 day retake, live at /dashboard/stoic-week for members.
export const metadata: Metadata = {
  title: 'How Stoic is your week? | Arete',
  description:
    'Eighteen everyday scenes, scored against Epictetus\'s three disciplines of desire, action and assent. See where you stand and what to practice this week.',
  alternates: { canonical: '/stoic-week' },
  // The share image is the opengraph-image and twitter-image files in this
  // folder (drawn by og/stoic-week.mjs). A page's openGraph replaces the
  // layout's whole block, so type and siteName are repeated here.
  openGraph: {
    type: 'website',
    siteName: 'Arete Academy',
    title: 'How Stoic is your week?',
    description: 'Eighteen everyday scenes. See where you stand in Epictetus\'s three disciplines, and what to practice this week.',
    url: '/stoic-week',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'How Stoic is your week?',
    description: 'Eighteen everyday scenes. See where you stand in Epictetus\'s three disciplines, and what to practice this week.',
  },
}

export default function StoicWeekPage() {
  return (
    <main className="min-h-screen bg-academy-bg text-academy-text">
      <header className="max-w-2xl mx-auto px-6 pt-8 flex items-center justify-between">
        <Link href="/" className="text-academy-gold text-[13px] font-extrabold tracking-[0.25em]">ARETE</Link>
        <div className="flex items-center gap-5">
          <Link href="/login" className="text-academy-muted text-sm hover:text-academy-text">Sign in</Link>
          <Link href="/signup" className="text-academy-gold text-sm font-semibold hover:opacity-80">Start free</Link>
        </div>
      </header>
      <div className="max-w-2xl mx-auto px-6 py-12 md:py-16">
        <StoicWeek mode="public" />
      </div>
    </main>
  )
}
