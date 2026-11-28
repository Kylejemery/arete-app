// What the G2 lens shows. Each screen is one rebuilt page: a status line, a
// numbered choice, an answer three rows at a time (tap for more), or a page
// of a Library book. Sources live on the phone.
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
export const LINE_CHARS = 44;
/** Answer rows per lens page. */
export const ANSWER_ROWS = 3;
/** Book rows per lens page. */
export const READ_ROWS = 4;

/** The glasses' contextual menu, the same on every page. */
export const HOME_MENU_ID = 1;
export const CONTINUE_READING_MENU_ID = 2;
const MENU = new MenuContainerProperty({
  menuItems: [
    new MenuItemProperty({ itemName: 'Home', itemID: HOME_MENU_ID }),
    new MenuItemProperty({ itemName: 'Continue reading', itemID: CONTINUE_READING_MENU_ID }),
  ],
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

/** Word-wrap one paragraph into lens rows. A word longer than a row is split. */
function wrapParagraph(p: string, width = LINE_CHARS): string[] {
  const rows: string[] = [];
  let row = '';
  for (let w of p.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)) {
    while (w.length > width) {
      if (row) { rows.push(row); row = ''; }
      rows.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!row) row = w;
    else if (row.length + 1 + w.length <= width) row += ` ${w}`;
    else { rows.push(row); row = w; }
  }
  if (row) rows.push(row);
  return rows;
}

/** An answer's lines, rewrapped into lens rows. */
export function answerRows(lines: string[]): string[] {
  return wrapParagraph(lines.join(' '));
}

/**
 * A book's text in lens rows. Paragraphs start indented instead of costing a
 * blank row, so a page holds as much text as it can.
 */
export function bookRows(body: string): string[] {
  const out: string[] = [];
  for (const para of body.split(/\n\s*\n/)) {
    const rows = wrapParagraph(para, LINE_CHARS - 2);
    if (!rows.length) continue;
    rows[0] = `  ${rows[0]}`;
    out.push(...rows);
  }
  return out;
}

export function pageCount(rows: number, perPage: number): number {
  return Math.max(1, Math.ceil(rows / perPage));
}

export function pageOf(rows: string[], page: number, perPage: number): string[] {
  return rows.slice(page * perPage, page * perPage + perPage);
}

/** The question as one lens row in quotes, cut at a word with an ellipsis. */
export function questionLine(question: string): string {
  const q = question.replace(/\s+/g, ' ').trim();
  const room = LINE_CHARS - 2;
  if (q.length <= room) return `“${q}”`;
  const cut = q.slice(0, room - 1).replace(/\s+\S*$/, '');
  return `“${cut || q.slice(0, room - 1)}…”`;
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
      ? 'ARETE  ·  Know Thyself\n\nHold or tap: ask a question\nDouble-tap: listen to the room\nMenu: continue reading'
      : 'ARETE  ·  Know Thyself\n\nSign in on your phone to begin.';
    return this.show({ textObject: [text(1, 'home', body, 50, 190, 1)] });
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
        yPosition: 100,
        width: W - 32,
        height: H - 116,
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

  /**
   * One page of an answer: the question (dim) above, the rows, and when the
   * answer runs on, "2/3 · tap: more" below.
   */
  answer(rows: string[], answered: boolean, question: string | undefined, page: number, pages: number): Promise<void> {
    const parts: TextContainerProperty[] = [];
    const q = question?.trim();
    if (q) parts.push(text(1, 'question', questionLine(q), 16, 44, 0, 2));
    parts.push(text(2, 'answer', rows.join('\n'), 66, 160, 1, answered ? 4 : 3));
    if (pages > 1) {
      const hint = page + 1 < pages ? 'tap: more' : 'tap: done';
      parts.push(text(3, 'pager', `${page + 1}/${pages}  ·  ${hint}`, 236, 40, 0, 1));
    }
    return this.show({ textObject: parts });
  }

  /** Listen mode at rest, with the last thing heard (dim) so the wearer knows it is working. */
  listening(counselorLabel: string, heard?: string): Promise<void> {
    const status = text(2, 'listen', `◦ listening  ·  ${counselorLabel}\nAsk anything; double-tap: home`, 200, 80, 1, 1);
    const h = heard?.trim();
    return this.show({ textObject: h ? [text(1, 'heard', questionLine(h), 120, 50, 0, 2), status] : [status] });
  }

  /** A page of a Library book: title (dim), rows, and where you are. */
  reading(title: string, rows: string[], where: string): Promise<void> {
    return this.show({
      textObject: [
        text(1, 'title', questionLine(title).replace(/[“”]/g, ''), 8, 36, 0, 1),
        text(2, 'page', rows.join('\n'), 46, 200, 1, 4),
        text(3, 'where', `${where}  ·  tap: next  ·  hold: back`, 248, 36, 0, 1),
      ],
    });
  }
}
