import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource/ibm-plex-sans 5.3.0 (SIL Open Font License 1.1, see ibm-plex-sans/OFL.txt).
export const plexSans = localFont({
  src: [
    { path: './ibm-plex-sans/ibm-plex-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './ibm-plex-sans/ibm-plex-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-plex-sans',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
