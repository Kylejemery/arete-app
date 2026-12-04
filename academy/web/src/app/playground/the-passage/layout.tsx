import { spectral } from '@/fonts/spectral';

/**
 * The Passage is printed on the same plate as The Long Filter and set in the
 * same body face, so the pair reads as one pair of working notes. Fraunces and
 * IBM Plex Mono come down from app/playground/layout.tsx; this segment adds
 * Spectral so the other experiments do not pay to load it.
 */

export default function ThePassageLayout({ children }: { children: React.ReactNode }) {
  return <div className={spectral.variable}>{children}</div>;
}
