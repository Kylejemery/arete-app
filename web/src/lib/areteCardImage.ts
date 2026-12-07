import {
  ARETE_LETTERS,
  CARD_SIZE,
  cardProgress,
  isMarked,
  type CardSquare,
} from '@/lib/areteCard';

/**
 * Draws the Arete card as a 1080 by 1350 PNG (Instagram's portrait size) to
 * save or post, on a plain canvas so the web needs no extra package. The
 * image holds only what the card shows: the year, the squares and how many
 * are done. No name, email or link. With showGoals off the squares are drawn
 * without their words, for someone who wants to show progress but keep the
 * goals private.
 *
 * The phone twin is components/AreteCardShareModal.tsx; keep the two looking
 * alike.
 */

export const SHARE_WIDTH = 1080;
export const SHARE_HEIGHT = 1350;

const GOLD = '#c9a84c';
const GOLD_LIGHT = '#f3d98b';
const INK = '#0f1724';
const TEXT = '#e6eef8';
const MUTED = '#8b90a0';

const PAD = 72;
const GAP = 12;
const CELL = (SHARE_WIDTH - PAD * 2 - GAP * (CARD_SIZE - 1)) / CARD_SIZE;
const GRID_TOP = 290;

export interface ShareImageOptions {
  showGoals: boolean;
}

/** The progress line under the year, or null before anything is done. */
export function shareProgressLine(squares: CardSquare[]): string | null {
  const p = cardProgress(squares);
  if (p.full) return 'Full card';
  if (p.done === 0) return null;
  const aretes = p.lines.length;
  return `${p.done} of ${p.goals} done${aretes > 0 ? ` · ${aretes} ${aretes === 1 ? 'Arete' : 'Aretes'}` : ''}`;
}

function cssFont(variable: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value ? `${value}, ${fallback}` : fallback;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Draws text one letter at a time with extra spacing (canvas letterSpacing is not everywhere yet). */
function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: 'left' | 'right' | 'center',
) {
  const chars = Array.from(text);
  const widths = chars.map(c => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let cx = align === 'left' ? x : align === 'right' ? x - total : x - total / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + spacing;
  });
  ctx.textAlign = prevAlign;
}

/** Splits text into lines that fit maxWidth, breaking a word only when it is wider than a line. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    if (ctx.measureText(word).width <= maxWidth) {
      line = word;
      continue;
    }
    // A single word wider than the square: break it by letters.
    let piece = '';
    for (const ch of Array.from(word)) {
      if (ctx.measureText(piece + ch).width > maxWidth && piece) {
        lines.push(piece);
        piece = ch;
      } else {
        piece += ch;
      }
    }
    line = piece;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Fits a goal into a box: the largest size whose wrapped lines fit, and at the
 * smallest size the lines that fit with an ellipsis on the last.
 */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: number,
  maxWidth: number,
  maxHeight: number,
): { size: number; lines: string[]; lineHeight: number } {
  const sizes = [28, 26, 24, 22, 20, 19, 18, 17, 16];
  for (const size of sizes) {
    ctx.font = `${weight} ${size}px ${family}`;
    const lineHeight = Math.round(size * 1.18);
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length * lineHeight <= maxHeight) return { size, lines, lineHeight };
  }
  const size = sizes[sizes.length - 1];
  ctx.font = `${weight} ${size}px ${family}`;
  const lineHeight = Math.round(size * 1.18);
  const max = Math.max(1, Math.floor(maxHeight / lineHeight));
  const lines = wrap(ctx, text, maxWidth).slice(0, max);
  let last = lines[lines.length - 1] ?? '';
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
  lines[lines.length - 1] = `${last.trimEnd()}…`;
  return { size, lines, lineHeight };
}

function drawCheck(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, stroke: string) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.45, cy + r * 0.02);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.38);
  ctx.lineTo(cx + r * 0.48, cy - r * 0.34);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Renders the card and returns it as a PNG blob. */
export async function renderAreteCardImage(
  squares: CardSquare[],
  year: number,
  { showGoals }: ShareImageOptions,
): Promise<Blob> {
  const serif = cssFont('--font-serif', 'Georgia, serif');
  const mono = cssFont('--font-mono', "'Courier New', monospace");

  // Make sure the web fonts are ready, or the canvas quietly falls back.
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.all([
      document.fonts.load(`600 64px ${serif}`),
      document.fonts.load(`400 24px ${serif}`),
      document.fonts.load(`italic 400 30px ${serif}`),
      document.fonts.load(`700 22px ${mono}`),
    ]).catch(() => undefined);
  }

  const canvas = document.createElement('canvas');
  canvas.width = SHARE_WIDTH;
  canvas.height = SHARE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');

  const progress = cardProgress(squares);

  // Background and frame
  const bg = ctx.createLinearGradient(0, 0, 0, SHARE_HEIGHT);
  bg.addColorStop(0, '#1d1d34');
  bg.addColorStop(1, '#0f1729');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  roundRect(ctx, 28, 28, SHARE_WIDTH - 56, SHARE_HEIGHT - 56, 30);
  ctx.strokeStyle = 'rgba(201,168,76,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';

  // Header: kicker, year, and progress or the tagline
  ctx.fillStyle = GOLD;
  ctx.font = `700 22px ${mono}`;
  drawSpaced(ctx, 'THE ARETE CARD', PAD, 96, 5, 'left');

  ctx.fillStyle = TEXT;
  ctx.font = `600 84px ${serif}`;
  ctx.textAlign = 'left';
  ctx.fillText(String(year), PAD - 3, 172);

  const line = shareProgressLine(squares);
  if (line) {
    ctx.fillStyle = GOLD;
    ctx.font = `700 22px ${mono}`;
    drawSpaced(ctx, line.toUpperCase(), SHARE_WIDTH - PAD, 168, 3, 'right');
  } else {
    ctx.fillStyle = GOLD;
    ctx.font = `italic 400 34px ${serif}`;
    ctx.textAlign = 'right';
    ctx.fillText('A year of excellence.', SHARE_WIDTH - PAD, 168);
  }

  // A R E T E across the top
  ctx.fillStyle = GOLD;
  ctx.font = `600 64px ${serif}`;
  ctx.textAlign = 'center';
  ARETE_LETTERS.forEach((l, i) => {
    ctx.fillText(l, PAD + i * (CELL + GAP) + CELL / 2, GRID_TOP - 26);
  });

  // The squares
  squares.forEach(s => {
    const col = s.position % CARD_SIZE;
    const row = Math.floor(s.position / CARD_SIZE);
    const x = PAD + col * (CELL + GAP);
    const y = GRID_TOP + row * (CELL + GAP);
    const marked = isMarked(s);
    const done = marked && !s.is_free;
    const lined = progress.inLine.has(s.position);
    const empty = !s.body.trim();

    roundRect(ctx, x, y, CELL, CELL, 18);
    ctx.fillStyle = done ? GOLD : s.is_free ? 'rgba(201,168,76,0.13)' : 'rgba(255,255,255,0.045)';
    ctx.fill();
    if (lined) {
      ctx.strokeStyle = GOLD_LIGHT;
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = done || s.is_free ? 'rgba(201,168,76,0.6)' : 'rgba(201,168,76,0.2)';
      ctx.lineWidth = 1.5;
    }
    ctx.stroke();

    const inset = 14;
    let top = y + inset;
    let height = CELL - inset * 2;

    if (s.is_free) {
      ctx.fillStyle = GOLD;
      ctx.font = `700 16px ${mono}`;
      const tagY = showGoals && !empty ? y + 34 : y + CELL / 2 + 6;
      drawSpaced(ctx, 'FREE', x + CELL / 2, tagY, 3, 'center');
      top = y + 44;
      height = CELL - 44 - inset;
    }

    if (showGoals && !empty) {
      if (done && !s.is_free) {
        // Leave room for the check in the corner.
        top += 12;
        height -= 12;
      }
      const weight = done ? 600 : 400;
      const fit = fitText(ctx, s.body, serif, weight, CELL - inset * 2, height);
      ctx.font = `${weight} ${fit.size}px ${serif}`;
      ctx.fillStyle = done ? INK : TEXT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const blockH = fit.lines.length * fit.lineHeight;
      const startY = top + (height - blockH) / 2 + fit.lineHeight / 2;
      fit.lines.forEach((l, i) => ctx.fillText(l, x + CELL / 2, startY + i * fit.lineHeight));
      ctx.textBaseline = 'alphabetic';
      if (done) drawCheck(ctx, x + CELL - 20, y + 20, 12, INK, GOLD);
    } else if (!showGoals && done) {
      drawCheck(ctx, x + CELL / 2, y + CELL / 2, 30, INK, GOLD);
    } else if (!showGoals && !empty && !s.is_free) {
      // A written goal, kept private: a small dot so the square reads as filled in.
      ctx.beginPath();
      ctx.arc(x + CELL / 2, y + CELL / 2, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(201,168,76,0.45)';
      ctx.fill();
    }
  });

  // Footer
  const footY = GRID_TOP + CARD_SIZE * CELL + (CARD_SIZE - 1) * GAP + 58;
  ctx.fillStyle = GOLD;
  ctx.font = `700 24px ${mono}`;
  drawSpaced(ctx, 'ARETE', PAD, footY, 10, 'left');
  ctx.fillStyle = MUTED;
  ctx.font = `italic 400 30px ${serif}`;
  ctx.textAlign = 'right';
  ctx.fillText('Be who you want to be.', SHARE_WIDTH - PAD, footY);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not make the image'))), 'image/png');
  });
}
