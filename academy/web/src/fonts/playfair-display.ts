import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource-variable/playfair-display 5.3.0 (SIL Open Font License 1.1, see playfair-display/OFL.txt).
export const playfair = localFont({
  src: [
    { path: './playfair-display/playfair-display-latin-wght-normal.woff2', weight: '400 900', style: 'normal' },
  ],
  variable: '--font-playfair',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
