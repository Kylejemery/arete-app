import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource/ibm-plex-mono 5.3.0 (SIL Open Font License 1.1, see ibm-plex-mono/OFL.txt).
export const plexMono = localFont({
  src: [
    { path: './ibm-plex-mono/ibm-plex-mono-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: './ibm-plex-mono/ibm-plex-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
  ],
  variable: '--font-plex-mono',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
