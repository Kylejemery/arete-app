import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource/spectral 5.3.0 (SIL Open Font License 1.1, see spectral/OFL.txt).
export const spectral = localFont({
  src: [
    { path: './spectral/spectral-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: './spectral/spectral-latin-300-italic.woff2', weight: '300', style: 'italic' },
    { path: './spectral/spectral-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './spectral/spectral-latin-400-italic.woff2', weight: '400', style: 'italic' },
    { path: './spectral/spectral-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './spectral/spectral-latin-600-italic.woff2', weight: '600', style: 'italic' },
  ],
  variable: '--font-spectral',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
