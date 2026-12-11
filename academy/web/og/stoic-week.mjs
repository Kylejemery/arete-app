// Renders the link preview for /stoic-week ("How Stoic is your week?") to
// src/app/stoic-week/opengraph-image.png and twitter-image.png (1200x630).
// Next serves them through its metadata file convention, so the quiz shares
// with its own card instead of the Academy one.
//
// Uses the ImageResponse renderer that ships inside Next (no browser needed).
// Fonts are static TTF cuts of the site's own woff2 files, in og/fonts (see
// og/README.md). Run from academy/web after `npm ci`:
//
//   node og/stoic-week.mjs
//
// Arete design system, academy scope: navy, one gold accent, Playfair
// Display, near-square corners, no dashes.

import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import React from 'react';

const require = createRequire(import.meta.url);
const { ImageResponse } = require('next/dist/compiled/@vercel/og/index.node.js');

const here = path.dirname(fileURLToPath(import.meta.url));
const font = (f) => readFile(path.join(here, 'fonts', f));
const out = path.join(here, '..', 'src', 'app', 'stoic-week');

const C = {
  bg: '#0a1628', card: '#111d30', border: '#1e3258', gold: '#c9a84c',
  gold13: 'rgba(201,168,76,0.13)', gold40: 'rgba(201,168,76,0.4)',
  text: '#f5edd6', body: '#e8d9b0', muted: '#7a8fa6',
};

const h = React.createElement;

const chip = (label) => h('div', {
  style: {
    fontFamily: 'JetBrains Mono', fontSize: 15, letterSpacing: 1.5, color: C.gold,
    background: C.card, border: `1px solid ${C.border}`, borderRadius: 2, padding: '8px 12px',
  },
}, label);

const card = h('div', {
  style: { width: 1200, height: 630, display: 'flex', background: C.bg, fontFamily: 'Inter', color: C.body },
},
  h('div', {
    style: {
      position: 'absolute', top: 32, left: 32, right: 32, bottom: 32, border: `1px solid ${C.gold13}`,
      padding: '44px 60px 40px', display: 'flex', flexDirection: 'column',
    },
  },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' } },
      h('div', { style: { fontSize: 20, fontWeight: 800, letterSpacing: 6, color: C.gold } }, 'ARETE ACADEMY'),
      h('div', { style: { fontFamily: 'Cormorant Garamond', fontStyle: 'italic', fontSize: 30, color: C.muted } }, 'a free quiz'),
    ),
    h('div', {
      style: {
        marginTop: 46, display: 'flex', flexWrap: 'wrap', fontFamily: 'Playfair Display', fontWeight: 500,
        fontSize: 92, lineHeight: 1.05, color: C.text,
      },
    },
      h('span', null, 'How '),
      h('span', { style: { color: C.gold } }, 'Stoic'),
      h('span', null, ' is your week?'),
    ),
    h('div', { style: { width: 72, height: 1, background: C.gold40, margin: '30px 0 22px' } }),
    h('div', { style: { fontFamily: 'Cormorant Garamond', fontSize: 33, lineHeight: 1.3, maxWidth: 980 } },
      'Eighteen everyday scenes, scored against Epictetus’s three disciplines. See where you stand, and what to practice this week.'),
    h('div', { style: { marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
        chip('DESIRE'), chip('ACTION'), chip('ASSENT'),
        h('div', { style: { marginLeft: 10, fontSize: 16, fontWeight: 500, color: C.muted } }, 'About five minutes, no account needed'),
      ),
      h('div', {
        style: { fontFamily: 'JetBrains Mono', fontSize: 16, letterSpacing: 2.5, textTransform: 'uppercase', color: C.gold },
      }, 'academy.pursuearete.com'),
    ),
  ),
);

const res = new ImageResponse(card, {
  width: 1200,
  height: 630,
  fonts: [
    { name: 'Playfair Display', data: await font('playfair-display-500.ttf'), weight: 500, style: 'normal' },
    { name: 'Cormorant Garamond', data: await font('cormorant-garamond-500.ttf'), weight: 500, style: 'normal' },
    { name: 'Cormorant Garamond', data: await font('cormorant-garamond-500-italic.ttf'), weight: 500, style: 'italic' },
    { name: 'Inter', data: await font('inter-500.ttf'), weight: 500, style: 'normal' },
    { name: 'Inter', data: await font('inter-800.ttf'), weight: 800, style: 'normal' },
    { name: 'JetBrains Mono', data: await font('jetbrains-mono-500.ttf'), weight: 500, style: 'normal' },
  ],
});

const png = path.join(out, 'opengraph-image.png');
await writeFile(png, Buffer.from(await res.arrayBuffer()));
await copyFile(png, path.join(out, 'twitter-image.png'));
console.log('wrote', path.relative(process.cwd(), png), 'and twitter-image.png');
