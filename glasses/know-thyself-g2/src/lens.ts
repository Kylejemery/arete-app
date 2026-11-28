// What the G2 lens shows. Each screen is one rebuilt page; the lens never
// carries more than a status line, a numbered choice, or an answer of at
// most three lines. Sources live on the phone.
//
// Layout assumes the 576 x 288 G2 canvas. Exactly one container per page
// captures input (SDK rule).

import {
  type EvenAppBridge,
  CreateStartUpPageContainer,
  MenuContainerProperty,
  MenuItemProperty,
  RebuildPageContainer,
  StartUpPageCreateResult,
  type TextContainerProperty,
  type ListContainerProperty,
} from '@evenrealities/even_hub_sdk';

const W = 576;
const H = 288;
export const MAX_LINES = 3;
export const LINE_CHARS = 44;

/** The glasses' contextual menu carries one item on every page: Home. */
export const HOME_MENU_ID = 1;
const MENU = new MenuContainerProperty({
  menuItems: [new MenuItemProperty({ itemName: 'Home', itemID: HOME_MENU_ID })],
});

type Page = { textObject?: TextContainerProperty[]; listObject?: ListContainerProperty[] };

function text(id: number, name: string, content: string, y: number, h: number, capture: 0 | 1, brightness = 4): TextContainerProperty {
  return {
    xPosition: 16,
    yPosition: y,
    width: W - 32,
    height: h,
    containerID: id,
    containerName: name,
    zOrderIndex: id,
    content,
    textColor: brightness,
    isEventCapture: capture,
  } as TextContainerProperty;
}

/** Client-side guard: the server already wraps, but never show a fourth line. */
export function clampLines(lines: string[]): string {
  const words = lines.join(' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const rows: string[] = [];
  let row = '';
  for (const w of words) {
    if (!row) row = w;
    else if (row.length + 1 + w.length <= LINE_CHARS) row += ` ${w}`;
    else {
      rows.push(row);
      row = w;
    }
  }
  if (row) rows.push(row);
  if (rows.length > MAX_LINES) {
    rows.length = MAX_LINES;
    rows[MAX_LINES - 1] = rows[MAX_LINES - 1].replace(/\s*\S*$/, '') + ' …';
  }
  return rows.join('\n');
}

/** The question as one lens row in quotes, cut at a word with an ellipsis. */
export function questionLine(question: string): string {
  const q = question.replace(/\s+/g, ' ').trim();
  const room = LINE_CHARS - 2;
  if (q.length <= room) return `“${q}”`;
  const cut = q.slice(0, room - 1).replace(/\s+\S*$/, '');
  return `“${cut || q.slice(0, room - 1)}…”`;
}

function withQuestion(question: string | undefined, body: TextContainerProperty): TextContainerProperty[] {
  const q = question?.trim();
  return q ? [text(1, 'question', questionLine(q), 20, 50, 0, 2), body] : [body];
}

export class Lens {
  private started = false;
  private bridge: EvenAppBridge | null;
  constructor(bridge: EvenAppBridge | null) {
    this.bridge = bridge;
  }

  private async show(page: Page): Promise<void> {
    if (!this.bridge) return;
    const containerTotalNum = (page.textObject?.length ?? 0) + (page.listObject?.length ?? 0);
    const payload = { containerTotalNum, ...page, menuObject: MENU };
    if (!this.started) {
      const r = await this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(payload));
      this.started = r === StartUpPageCreateResult.success;
      if (!this.started) console.warn('[lens] startup page rejected', r);
      return;
    }
    const ok = await this.bridge.rebuildPageContainer(new RebuildPageContainer(payload));
    if (!ok) console.warn('[lens] rebuild rejected');
  }

  home(signedIn: boolean): Promise<void> {
    const body = signedIn
      ? 'ARETE  ·  Know Thyself\n\nHold or tap: ask a question\nDouble-tap: listen to the room'
      : 'ARETE  ·  Know Thyself\n\nSign in on your phone to begin.';
    return this.show({ textObject: [text(1, 'home', body, 60, 170, 1)] });
  }

  recording(): Promise<void> {
    return this.show({ textObject: [text(1, 'rec', '● Listening to your question\n\nRelease or tap to send', 80, 130, 1)] });
  }

  status(line: string): Promise<void> {
    return this.show({ textObject: [text(1, 'status', line, 110, 70, 1, 3)] });
  }

  /** The numbered cabinet choice under the heard question. */
  choice(question: string, labels: string[]): Promise<void> {
    const heard = question.length > 80 ? `${question.slice(0, 78)}…` : question;
    return this.show({
      textObject: [text(1, 'heard', `“${heard}”`, 16, 80, 0, 2)],
      listObject: [{
        xPosition: 16,
        yPosition: 110,
        width: W - 32,
        height: H - 130,
        containerID: 2,
        containerName: 'cabinet',
        zOrderIndex: 2,
        itemContainer: {
          itemCount: labels.length,
          itemName: labels.map((l, i) => `${i + 1}  ${l}`),
          isItemSelectBorderEn: 1,
        },
        isEventCapture: 1,
      } as ListContainerProperty],
    });
  }

  /** The answer, with the question it answers as one dim line above it. */
  answer(lines: string[], answered: boolean, question?: string): Promise<void> {
    return this.show({ textObject: withQuestion(question, text(2, 'answer', clampLines(lines), 80, 150, 1, answered ? 4 : 3)) });
  }

  /** Listen mode at rest, with the last thing heard (dim) so the wearer knows it is working. */
  listening(counselorLabel: string, heard?: string): Promise<void> {
    const status = text(2, 'listen', `◦ listening  ·  ${counselorLabel}\nAsk anything; double-tap: home`, 200, 80, 1, 1);
    const h = heard?.trim();
    return this.show({ textObject: h ? [text(1, 'heard', questionLine(h), 120, 50, 0, 2), status] : [status] });
  }

  /** A listen-mode line; when the wearer asked by name, the question shows above it. */
  chime(lines: string[], question?: string): Promise<void> {
    return this.show({ textObject: withQuestion(question, text(2, 'chime', clampLines(lines), 80, 150, 1, 4)) });
  }
}
