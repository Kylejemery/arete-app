import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource-variable/newsreader 5.3.0 (SIL Open Font License 1.1, see newsreader/OFL.txt).
export const newsreader = localFont({
  src: [
    { path: './newsreader/newsreader-latin-wght-normal.woff2', weight: '200 800', style: 'normal' },
    { path: './newsreader/newsreader-latin-wght-italic.woff2', weight: '200 800', style: 'italic' },
  ],
  variable: '--font-newsreader',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
