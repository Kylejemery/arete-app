import { spectral } from '@/fonts/spectral';

/**
 * The Long Filter is set on a pale plate rather than the Playground's tape, and
 * its body face is Spectral. Fraunces and IBM Plex Mono already come down from
 * the Playground layout; this segment adds the one family the note needs, so
 * the other experiments do not pay to load it.
 */

export default function LongFilterLayout({ children }: { children: React.ReactNode }) {
  return <div className={spectral.variable}>{children}</div>;
}
