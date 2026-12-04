import localFont from 'next/font/local';

// Served from the repo rather than fetched from Google Fonts at build time,
// because next/font/google fails intermittently on the Vercel builder.
// Latin subset from @fontsource/jetbrains-mono 5.3.0 (SIL Open Font License 1.1, see jetbrains-mono/OFL.txt).
export const jetbrains = localFont({
  src: [
    { path: './jetbrains-mono/jetbrains-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './jetbrains-mono/jetbrains-mono-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-jetbrains',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
