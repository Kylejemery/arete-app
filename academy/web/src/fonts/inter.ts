import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource-variable/inter 5.3.0 (SIL Open Font License 1.1, see inter/OFL.txt).
export const inter = localFont({
  src: [
    { path: './inter/inter-latin-wght-normal.woff2', weight: '100 900', style: 'normal' },
  ],
  variable: '--font-inter',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
