import localFont from 'next/font/local';

// Cormorant Garamond, latin subset, served from the repo rather than fetched
// from Google Fonts at build time. The Vercel build of the academy project
// started failing inside next/font/google while loading this family, so the
// Library and Observatory pages load the same files from here instead.
// Files come from @fontsource/cormorant-garamond 5.3.0 (SIL Open Font
// License 1.1, see cormorant-garamond/OFL.txt).
export const cormorant = localFont({
  src: [
    { path: './cormorant-garamond/cormorant-garamond-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './cormorant-garamond/cormorant-garamond-latin-400-italic.woff2', weight: '400', style: 'italic' },
    { path: './cormorant-garamond/cormorant-garamond-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './cormorant-garamond/cormorant-garamond-latin-500-italic.woff2', weight: '500', style: 'italic' },
    { path: './cormorant-garamond/cormorant-garamond-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './cormorant-garamond/cormorant-garamond-latin-600-italic.woff2', weight: '600', style: 'italic' },
  ],
  variable: '--font-cormorant',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
