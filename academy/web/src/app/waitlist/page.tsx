import { redirect } from 'next/navigation'

// The Academy no longer takes applications: anyone can open PHIL 701 with a
// free account. The route stays so old links (posts, emails)
// land on the sign-up page instead of a 404. The academy_waitlist table is
// left as it is; nothing writes to it now.
export default function WaitlistPage() {
  redirect('/signup')
}
