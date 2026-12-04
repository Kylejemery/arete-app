import type { Metadata } from 'next';
import { fraunces } from '@/fonts/fraunces';
import { newsreader } from '@/fonts/newsreader';
import { plexMono } from '@/fonts/ibm-plex-mono';
import { plexSans } from '@/fonts/ibm-plex-sans';

/**
 * The four families for Perspectives, loaded once for this route segment and
 * exposed as CSS variables that perspectives.css reads (--font-fraunces, etc.).
 * The typographic split is the argument in miniature: one man wrote (Newsreader),
 * the other was recorded (IBM Plex Mono).
 */

// Fraunces is the display face; its WONK/SOFT/opsz axes are used directly in
// perspectives.css, so the font file carries them beyond the weight axis.
// Newsreader is the notebook: a reading serif, because the father composed his words.
// IBM Plex Mono is the tapes: transcript type, because a machine captured his.
// IBM Plex Sans is for dates, refs and labels: utility only.

export const metadata: Metadata = {
  title: 'Perspectives — Arete Academy',
  description:
    'Socratic intellectualism read through paired first-person documents rather than exposition.',
};

export default function PerspectivesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${fraunces.variable} ${newsreader.variable} ${plexMono.variable} ${plexSans.variable}`}
    >
      {children}
    </div>
  );
}
