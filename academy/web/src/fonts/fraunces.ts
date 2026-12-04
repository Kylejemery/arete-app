import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource-variable/fraunces 5.3.0 (SIL Open Font License 1.1, see fraunces/OFL.txt).
// The full variable file carries the wght, opsz, SOFT and WONK axes, the same
// axes the Google call asked for.
export const fraunces = localFont({
  src: [
    { path: './fraunces/fraunces-latin-full-normal.woff2', weight: '100 900', style: 'normal' },
  ],
  variable: '--font-fraunces',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
