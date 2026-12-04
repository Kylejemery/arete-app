import type { Metadata } from 'next';
import { fraunces } from '@/fonts/fraunces';
import { newsreader } from '@/fonts/newsreader';
import { plexMono } from '@/fonts/ibm-plex-mono';
import { plexSans } from '@/fonts/ibm-plex-sans';
import './playground.css';

/**
 * The Arete AI Playground — a place to test ideas against the corpus.
 *
 * It borrows the four type families from Perspectives so an essay dropped into
 * the playground reads the same, and adds the discussion board on top. The
 * fonts are exposed as CSS variables (--font-fraunces, etc.) that both
 * playground.css and perspectives.css read.
 */

export const metadata: Metadata = {
  title: 'The Playground — Arete Academy',
  description:
    'An experimental workshop for testing ideas against the corpus — perspective essays, the situations game, and an open line to the tradition.',
};

export default function PlaygroundLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${fraunces.variable} ${newsreader.variable} ${plexMono.variable} ${plexSans.variable}`}
    >
      {children}
    </div>
  );
}
