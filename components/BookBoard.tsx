import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ComponentType, type Dispatch, type RefObject, type SetStateAction } from 'react';
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import {
  addBoardGroup,
  BOARD_GAP,
  BOARD_PAD,
  boardCards,
  CARD_H,
  CARD_KIND_LABEL,
  CARD_W,
  deleteBoardGroup,
  GROUP_COLORS,
  GROUP_HEX,
  groupAt,
  layoutCards,
  MIN_GROUP_H,
  MIN_GROUP_W,
  rectsOverlap,
  saveCardPlaces,
  updateBoardGroup,
  type BoardCard,
  type BoardGroup,
  type BoardItem,
  type CardPlace,
  type GroupColor,
  type Point,
  type Rect,
} from '@/lib/bookBoard';
import { otherSide, type BookConnection, type BookNote } from '@/lib/bookNotes';
import { useAnswerInCabinet } from '@/components/PassageQuestionBlock';

/**
 * The board view of a book page on the phone: every quote, idea, page note and
 * connection as an index card the reader can move around and gather into
 * named groups. The phone twin of web/src/components/BookBoard.tsx, reading
 * and writing the same rows, so a board looks the same on both.
 *
 * The board is drawn at full size and scaled to fit the screen (pinch, or
 * the zoom buttons, change the scale), so stored places are the same units
 * the web uses. Touch rules for a board that also scrolls: hold a card, or a
 * group's header or corner, for a moment to pick it up, then drag; a quick
 * swipe scrolls; a tap opens the card or the group. Carrying a card to the
 * board's edge scrolls the board under it, so a card can travel further than
 * one screen.
 *
 * A card belongs to the group its centre sits in, as on the web: dropping a
 * card into a group joins it, dragging it out leaves, moving a group carries
 * its cards, and resizing one re-counts them. A card that has never been
 * moved is laid out in a column by kind; the first move on the board fixes
 * those in place too, so later moves never shuffle them.
 *
 * With allBooks set, the same board holds the cards of every book (All
 * notes): each card names its book, and the places and groups are kept under
 * ALL_BOOKS_KEY rather than a book's key.
 */

const GOLD = '#c9a84c';
const MUTED = '#9aa0a6';
const TEXT = '#e6eef8';
const HOLD_MS = 280;
const HEADER_H = 44;
const ZOOMS = [0.35, 0.5, 0.65, 0.8, 1, 1.25, 1.5];
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.6;
const ZOOM_KEY = 'arete.board.zoom';
/** How near the board's edge (screen points) a dragged card starts it scrolling. */
const EDGE = 56;
/** Fastest the board scrolls under a dragged card, in screen points a frame. */
const EDGE_SPEED = 16;
/** Spare board beyond the last card while something is being dragged, so
 *  there is somewhere to scroll to. */
const DRAG_ROOM = 720;

// start is where the finger went down (screen) and scroll0 where the board
// was scrolled to then, so a move is the finger's travel plus the board's.
type Drag =
  | { type: 'card'; id: string; start: Point; scroll0: Point; origin: Point }
  | { type: 'group'; id: string; start: Point; scroll0: Point; origin: Rect; members: { id: string; origin: Point }[] }
  | { type: 'resize'; id: string; start: Point; scroll0: Point; origin: Rect };

type PanEvent = { absoluteX: number; absoluteY: number };
/** Where a tap landed, in the tapped view's own points. */
type TapEvent = { x: number; y: number };

const clampPoint = (p: Point): Point => ({ x: Math.max(0, Math.round(p.x)), y: Math.max(0, Math.round(p.y)) });
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
const between = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** How fast to scroll for a finger at pos, in a frame running from lo to hi:
 *  nothing away from the edges, faster the deeper into an edge it goes. */
const edgeSpeed = (pos: number, lo: number, hi: number) => {
  if (pos < lo + EDGE) return -EDGE_SPEED * Math.min(1, (lo + EDGE - pos) / EDGE);
  if (pos > hi - EDGE) return EDGE_SPEED * Math.min(1, (pos - (hi - EDGE)) / EDGE);
  return 0;
};

export default function BookBoard(props: {
  bookKey: string;
  notes: BookNote[];
  connections: BookConnection[];
  groups: BoardGroup[];
  items: BoardItem[];
  setGroups: Dispatch<SetStateAction<BoardGroup[]>>;
  setItems: Dispatch<SetStateAction<BoardItem[]>>;
  /** False when the board tables could not be read; the board still works but keeps nothing. */
  canSave: boolean;
  onOpenNote: (note: BookNote) => void;
  onOpenConnection: (c: BookConnection) => void;
  onError: (msg: string) => void;
  /** Cards from every book: each card names its book. */
  allBooks?: boolean;
  /** Cards to draw. The rest keep their places but are hidden, so a filter
   *  never moves anything. */
  visible?: (card: BoardCard) => boolean;
}) {
  const {
    bookKey, notes, connections, groups, items, setGroups, setItems, canSave,
    onOpenNote, onOpenConnection, onError, allBooks = false, visible,
  } = props;

  const cards = useMemo(() => boardCards(notes, connections), [notes, connections]);
  const places = useMemo(() => layoutCards(cards, items, groups), [cards, items, groups]);
  const linksByNote = useMemo(() => {
    const m = new Map<string, BookConnection[]>();
    for (const c of connections) if (c.note_id) m.set(c.note_id, [...(m.get(c.note_id) ?? []), c]);
    return m;
  }, [connections]);

  // ── The frame, its scroll and its size ──────────────────────────────────
  // The board scrolls in two nested scroll views (up and down outside, across
  // inside). Where they are scrolled to is kept here, both as the user
  // scrolls and as the board scrolls itself (under a dragged card, or to keep
  // a pinch centred).

  const vScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const hScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const frameRef = useRef<View>(null);
  const scrollAt = useRef<Point>({ x: 0, y: 0 });
  /** The card, group or corner being carried, if any. */
  const drag = useRef<Drag | null>(null);
  // While a drag scrolls the board itself, the scroll views' own reports
  // arrive late and would set it back, so they are only heard between drags.
  const onScrollX = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!drag.current) scrollAt.current.x = e.nativeEvent.contentOffset.x;
  };
  const onScrollY = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!drag.current) scrollAt.current.y = e.nativeEvent.contentOffset.y;
  };
  /** The frame's size, from layout, and its place on screen, measured when a
   *  drag starts (so it is right even after the page has scrolled). */
  const frameSize = useRef({ w: 0, h: 0 });
  const frameOnScreen = useRef<Rect | null>(null);
  /** The board's drawn size (canvas times zoom), set each render. */
  const contentSize = useRef({ w: 0, h: 0 });

  const scrollTo = (x: number, y: number) => {
    const maxX = Math.max(0, contentSize.current.w - frameSize.current.w);
    const maxY = Math.max(0, contentSize.current.h - frameSize.current.h);
    const nx = between(Math.round(x), 0, maxX);
    const ny = between(Math.round(y), 0, maxY);
    if (nx !== scrollAt.current.x) hScroll.current?.scrollTo({ x: nx, animated: false });
    if (ny !== scrollAt.current.y) vScroll.current?.scrollTo({ y: ny, animated: false });
    scrollAt.current = { x: nx, y: ny };
  };

  // ── Zoom ────────────────────────────────────────────────────────────────
  // Pinching scales the drawn board straight away (the scale and shift below,
  // which move nothing but pixels), keeping the point between the fingers
  // still. When the fingers lift, the zoom is kept and the board is scrolled
  // so that the same point stays put, and the shift goes back to nothing in
  // the same frame. The zoom buttons take the same path, about the centre.

  const [zoom, setZoom] = useState(0.65);
  const scaleAnim = useRef(new Animated.Value(0.65)).current;
  const shiftX = useRef(new Animated.Value(0)).current;
  const shiftY = useRef(new Animated.Value(0)).current;
  const pendingScroll = useRef<Point | null>(null);
  const [pinching, setPinching] = useState(false);
  const pinch = useRef<{ base: number; at: Point; focal: Point; scale: number } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(ZOOM_KEY)
      .then(v => {
        const z = Number(v);
        if (v != null && Number.isFinite(z) && z >= MIN_ZOOM && z <= MAX_ZOOM) setZoom(z);
      })
      .catch(() => {});
  }, []);

  // A new zoom is drawn by a new layout; once it is in, scroll to where the
  // zoom asked to be and drop the temporary shift. Done on the next frame so
  // the scroll views know their new size before they are asked to scroll.
  useLayoutEffect(() => {
    const target = pendingScroll.current;
    pendingScroll.current = null;
    scaleAnim.setValue(zoom);
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      scrollTo(target.x, target.y);
      shiftX.setValue(0);
      shiftY.setValue(0);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  /** Show the board at scale z, with the board point at kept still at the
   *  frame point focal (both as they were at zoom base). */
  const previewZoom = (base: number, at: Point, z: number) => {
    scaleAnim.setValue(z);
    shiftX.setValue(at.x * (base - z));
    shiftY.setValue(at.y * (base - z));
  };

  const commitZoom = (base: number, at: Point, focal: Point, z: number) => {
    if (z === base) {
      shiftX.setValue(0);
      shiftY.setValue(0);
      scaleAnim.setValue(z);
      return;
    }
    previewZoom(base, at, z);
    pendingScroll.current = { x: at.x * z - focal.x, y: at.y * z - focal.y };
    setZoom(z);
    AsyncStorage.setItem(ZOOM_KEY, String(z)).catch(() => {});
  };

  /** Board point under a point of the frame, at the current zoom. */
  const boardPointAt = (focal: Point): Point => ({
    x: (scrollAt.current.x + focal.x) / zoom,
    y: (scrollAt.current.y + focal.y) / zoom,
  });

  const stepZoom = (dir: 1 | -1) => {
    const next = dir > 0 ? ZOOMS.find(z => z > zoom + 0.001) : [...ZOOMS].reverse().find(z => z < zoom - 0.001);
    if (next == null) return;
    const focal = { x: frameSize.current.w / 2, y: frameSize.current.h / 2 };
    commitZoom(zoom, boardPointAt(focal), focal, next);
  };

  const pinchStart = (e: { focalX: number; focalY: number }) => {
    if (drag.current) return;
    const focal = { x: e.focalX, y: e.focalY };
    pinch.current = { base: zoom, at: boardPointAt(focal), focal, scale: 1 };
    setPinching(true);
  };

  const pinchMove = (e: { scale: number }) => {
    const p = pinch.current;
    if (!p) return;
    p.scale = e.scale;
    previewZoom(p.base, p.at, clampZoom(p.base * e.scale));
  };

  const pinchEnd = () => {
    const p = pinch.current;
    pinch.current = null;
    setPinching(false);
    if (p) commitZoom(p.base, p.at, p.focal, clampZoom(p.base * p.scale));
  };

  // ── Dragging ────────────────────────────────────────────────────────────
  // While a card or group moves, its offset lives in an Animated value so the
  // board does not re-render on every frame. Resizing re-renders, which is
  // fine for one group.

  const offset = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [moving, setMoving] = useState<{ ids: Set<string>; groupId: string | null } | null>(null);
  const [resizing, setResizing] = useState<(Rect & { id: string }) | null>(null);
  /** The finger's last place in a drag, for the edge scroll to carry on from. */
  const lastPan = useRef<PanEvent | null>(null);
  const edgeFrame = useRef<number | null>(null);

  const delta = (d: Drag, e: PanEvent): Point => ({
    x: (e.absoluteX - d.start.x + scrollAt.current.x - d.scroll0.x) / zoom,
    y: (e.absoluteY - d.start.y + scrollAt.current.y - d.scroll0.y) / zoom,
  });

  const posOf = (cardId: string): Point => places.get(cardId) ?? { x: BOARD_PAD, y: BOARD_PAD };
  const rectOf = (g: BoardGroup): Rect => (resizing?.id === g.id ? resizing : g);

  const stopEdgeScroll = () => {
    if (edgeFrame.current != null) cancelAnimationFrame(edgeFrame.current);
    edgeFrame.current = null;
    lastPan.current = null;
  };

  /** One frame of scrolling under a card held near the frame's edge. The
   *  board moves, so the card is moved with it (follow), and follow asks for
   *  the next frame for as long as the finger stays at the edge. */
  const edgeTick = () => {
    edgeFrame.current = null;
    const e = lastPan.current;
    const box = frameOnScreen.current;
    if (!drag.current || !e || !box) return;
    const vx = edgeSpeed(e.absoluteX, box.x, box.x + box.w);
    const vy = edgeSpeed(e.absoluteY, box.y, box.y + box.h);
    if (!vx && !vy) return;
    const before = { ...scrollAt.current };
    scrollTo(before.x + vx, before.y + vy);
    if (scrollAt.current.x === before.x && scrollAt.current.y === before.y) return;
    follow(e);
  };

  const pickUp = (d: Drag) => {
    drag.current = d;
    offset.setValue({ x: 0, y: 0 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    frameRef.current?.measureInWindow((x, y, w, h) => { frameOnScreen.current = { x, y, w, h }; });
    if (d.type === 'card') setMoving({ ids: new Set([d.id]), groupId: null });
    else if (d.type === 'group') setMoving({ ids: new Set(d.members.map(m => m.id)), groupId: d.id });
    else setResizing({ id: d.id, ...d.origin });
  };

  const follow = (e: PanEvent) => {
    const d = drag.current;
    if (!d) return;
    lastPan.current = { absoluteX: e.absoluteX, absoluteY: e.absoluteY };
    const { x, y } = delta(d, e);
    if (d.type === 'resize') {
      setResizing({
        id: d.id,
        x: d.origin.x,
        y: d.origin.y,
        w: Math.max(MIN_GROUP_W, Math.round(d.origin.w + x)),
        h: Math.max(MIN_GROUP_H, Math.round(d.origin.h + y)),
      });
    } else {
      offset.setValue({ x, y });
    }
    if (edgeFrame.current == null) edgeFrame.current = requestAnimationFrame(() => live.current.edgeTick());
  };

  // The offset is left as it is when a drag ends: the re-render that puts the
  // card at its new place also takes the offset off it, in the same frame.
  const putDown = (e: PanEvent) => {
    const d = drag.current;
    stopEdgeScroll();
    if (!d) return;
    const { x: dx, y: dy } = delta(d, e);
    drag.current = null;
    if (d.type === 'card') {
      reconcile(new Map([[d.id, clampPoint({ x: d.origin.x + dx, y: d.origin.y + dy })]]), groups);
    } else if (d.type === 'group') {
      const x = Math.max(0, Math.round(d.origin.x + dx));
      const y = Math.max(0, Math.round(d.origin.y + dy));
      const moved = new Map<string, Point>();
      for (const m of d.members) {
        moved.set(m.id, clampPoint({ x: m.origin.x + x - d.origin.x, y: m.origin.y + y - d.origin.y }));
      }
      commitGroup(d.id, { x, y }, moved);
    } else {
      const w = Math.max(MIN_GROUP_W, Math.round(d.origin.w + dx));
      const h = Math.max(MIN_GROUP_H, Math.round(d.origin.h + dy));
      commitGroup(d.id, { w, h }, new Map());
    }
    setMoving(null);
    setResizing(null);
  };

  const drop = () => {
    stopEdgeScroll();
    if (!drag.current) return;
    drag.current = null;
    offset.setValue({ x: 0, y: 0 });
    setMoving(null);
    setResizing(null);
  };

  useEffect(() => () => stopEdgeScroll(), []);

  /** What a gesture is on: a card, a group's header, or a group's corner. */
  type Target = { type: Drag['type']; id: string };

  const startDrag = (t: Target, e: PanEvent): Drag | null => {
    const start = { x: e.absoluteX, y: e.absoluteY };
    const scroll0 = { ...scrollAt.current };
    if (t.type === 'card') return { type: 'card', id: t.id, start, scroll0, origin: posOf(t.id) };
    const g = groups.find(x => x.id === t.id);
    if (!g) return null;
    const origin = { x: g.x, y: g.y, w: g.w, h: g.h };
    if (t.type === 'resize') return { type: 'resize', id: g.id, start, scroll0, origin };
    return {
      type: 'group',
      id: g.id,
      start,
      scroll0,
      origin,
      members: cards.filter(c => places.get(c.id)?.groupId === g.id).map(c => ({ id: c.id, origin: posOf(c.id) })),
    };
  };

  // A kept passage with the Cabinet's question has an Answer row at the foot
  // of its card. The card's own tap decides between that row and the note,
  // by where the finger landed: a button inside the card would race the
  // card's tap and hold gestures. answerTop is the row's top, in card points.
  const answerTop = useRef(new Map<string, number>()).current;
  const answerInCabinet = useAnswerInCabinet();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const answer = async (note: BookNote) => {
    if (openingId) return;
    setOpeningId(note.id);
    const ok = await answerInCabinet(note);
    setOpeningId(null);
    if (!ok) onError("The Cabinet couldn't open just now. Try again in a moment.");
  };

  const tapOn = (t: Target, e?: TapEvent) => {
    if (t.type === 'card') {
      const card = cards.find(c => c.id === t.id);
      const top = answerTop.get(t.id);
      if (card?.note?.question && top != null && e && e.y >= top - 6) void answer(card.note);
      else if (card?.note) onOpenNote(card.note);
      else if (card?.connection) onOpenConnection(card.connection);
    } else if (t.type === 'group') {
      const g = groups.find(x => x.id === t.id);
      if (g) openGroup(g);
    }
  };

  // Each card and group gets its gestures once and keeps them. The gestures
  // reach this render's functions through a ref, so a re-render in the middle
  // of a drag (the pick-up itself causes one) never reconfigures a gesture
  // that is running.
  const live = useRef({ startDrag, tapOn, pickUp, follow, putDown, drop, edgeTick, pinchStart, pinchMove, pinchEnd });
  live.current = { startDrag, tapOn, pickUp, follow, putDown, drop, edgeTick, pinchStart, pinchMove, pinchEnd };
  const gestures = useRef(new Map<string, ReturnType<typeof Gesture.Exclusive> | ReturnType<typeof Gesture.Pan>>()).current;

  const gestureFor = (t: Target) => {
    const key = `${t.type}:${t.id}`;
    const have = gestures.get(key);
    if (have) return have;
    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .activateAfterLongPress(HOLD_MS)
      .onStart(e => {
        const d = live.current.startDrag(t, e);
        if (d) live.current.pickUp(d);
      })
      .onUpdate(e => live.current.follow(e))
      .onEnd((e, success) => (success ? live.current.putDown(e) : live.current.drop()))
      .onFinalize(() => live.current.drop());
    const made = t.type === 'resize'
      ? pan
      : Gesture.Exclusive(
          pan,
          Gesture.Tap()
            .runOnJS(true)
            .maxDuration(HOLD_MS)
            .onEnd((e, success) => { if (success) live.current.tapOn(t, { x: e.x, y: e.y }); }),
        );
    gestures.set(key, made);
    return made;
  };

  // Two fingers on the board zoom it, alongside the scroll views (which stop
  // scrolling while the pinch lasts). Made once, like the card gestures.
  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        // The gesture handler's scroll views hand their handler to the ref,
        // which is what this takes; its types only name component refs.
        .simultaneousWithExternalGesture(
          vScroll as unknown as RefObject<ComponentType>,
          hScroll as unknown as RefObject<ComponentType>,
        )
        .onStart(e => live.current.pinchStart(e))
        .onUpdate(e => live.current.pinchMove(e))
        .onFinalize(() => live.current.pinchEnd()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ── Saving ──────────────────────────────────────────────────────────────

  /** Bring every card's group in line with where it now sits, store what
   *  changed, and fix in place any card still laid out by kind. */
  const reconcile = (moved: Map<string, Point>, nextGroups: BoardGroup[]) => {
    const changes: (CardPlace & { cardId: string })[] = [];
    for (const card of cards) {
      const cur = places.get(card.id);
      if (!cur) continue;
      const p = moved.get(card.id) ?? { x: cur.x, y: cur.y };
      const groupId = groupAt(p, nextGroups)?.id ?? null;
      if (cur.saved && cur.x === p.x && cur.y === p.y && cur.groupId === groupId) continue;
      changes.push({ cardId: card.id, noteId: card.note?.id, connectionId: card.connection?.id, x: p.x, y: p.y, groupId });
    }
    if (changes.length === 0) return;

    setItems(prev => {
      const next = [...prev];
      for (const ch of changes) {
        const at = next.findIndex(i => (ch.noteId ? i.note_id === ch.noteId : i.connection_id === ch.connectionId));
        const item: BoardItem = {
          id: at >= 0 ? next[at].id : `local:${ch.cardId}`,
          book_key: bookKey,
          note_id: ch.noteId ?? null,
          connection_id: ch.connectionId ?? null,
          group_id: ch.groupId,
          x: ch.x,
          y: ch.y,
        };
        if (at >= 0) next[at] = item;
        else next.push(item);
      }
      return next;
    });

    // A group made while the board could not save has a local id the database
    // has never seen, so nothing is written for it.
    if (canSave) {
      saveCardPlaces(bookKey, changes).then(ok => {
        if (!ok) onError('The board could not be saved. Your last move may not be kept.');
      });
    }
  };

  const commitGroup = (id: string, fields: Partial<Rect>, moved: Map<string, Point>) => {
    const nextGroups = groups.map(g => (g.id === id ? { ...g, ...fields } : g));
    setGroups(nextGroups);
    reconcile(moved, nextGroups);
    if (canSave && !id.startsWith('local:')) {
      updateBoardGroup(id, fields).then(ok => {
        if (!ok) onError('The group could not be saved. Try again in a moment.');
      });
    }
  };

  // ── Groups ──────────────────────────────────────────────────────────────

  /** A new group goes in the first clear space in view, so it starts empty. */
  const newGroup = async () => {
    const w = CARD_W * 2 + 64;
    const h = CARD_H + 96;
    const left = scrollAt.current.x / zoom + BOARD_PAD;
    const top = scrollAt.current.y / zoom + BOARD_PAD;
    const taken: Rect[] = [
      ...groups.map(g => ({ x: g.x, y: g.y, w: g.w, h: g.h })),
      ...cards.map(c => ({ ...posOf(c.id), w: CARD_W, h: CARD_H })),
    ];
    let spot: Point | null = null;
    for (let row = 0; row < 40 && !spot; row++) {
      for (let col = 0; col < 4 && !spot; col++) {
        const r = { x: left + col * (CARD_W + BOARD_GAP), y: top + row * 40, w, h };
        if (!taken.some(t => rectsOverlap(r, t))) spot = { x: r.x, y: r.y };
      }
    }
    if (!spot) spot = { x: BOARD_PAD, y: Math.max(BOARD_PAD, ...taken.map(t => t.y + t.h)) + 48 };

    const color = GROUP_COLORS[groups.length % GROUP_COLORS.length];
    const fields = { name: `Group ${groups.length + 1}`, color, x: Math.round(spot.x), y: Math.round(spot.y), w, h };
    let made: BoardGroup | null = null;
    if (canSave) {
      made = await addBoardGroup(bookKey, fields);
      if (!made) { onError('The group could not be made. Try again in a moment.'); return; }
    } else {
      made = { id: `local:${Date.now()}`, book_key: bookKey, created_at: new Date().toISOString(), ...fields };
    }
    const nextGroups = [...groups, made];
    setGroups(nextGroups);
    reconcile(new Map(), nextGroups);
  };

  // The group being edited (name, colour, remove), or null.
  const [editGroup, setEditGroup] = useState<BoardGroup | null>(null);
  const [groupName, setGroupName] = useState('');

  const openGroup = (g: BoardGroup) => {
    setGroupName(g.name);
    setEditGroup(g);
  };

  const closeGroup = () => {
    const g = editGroup;
    setEditGroup(null);
    if (!g) return;
    const name = groupName.trim() || 'Group';
    if (name === g.name) return;
    setGroups(prev => prev.map(x => (x.id === g.id ? { ...x, name } : x)));
    if (canSave && !g.id.startsWith('local:')) updateBoardGroup(g.id, { name });
  };

  const recolorGroup = (color: GroupColor) => {
    const g = editGroup;
    if (!g || g.color === color) return;
    setEditGroup({ ...g, color });
    setGroups(prev => prev.map(x => (x.id === g.id ? { ...x, color } : x)));
    if (canSave && !g.id.startsWith('local:')) updateBoardGroup(g.id, { color });
  };

  const removeGroup = () => {
    const g = editGroup;
    if (!g) return;
    Alert.alert(`Remove "${g.name}"?`, 'Its cards stay where they are.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive', onPress: async () => {
          if (canSave && !g.id.startsWith('local:') && !(await deleteBoardGroup(g.id))) {
            onError('The group could not be removed. Try again in a moment.');
            return;
          }
          setEditGroup(null);
          const nextGroups = groups.filter(x => x.id !== g.id);
          setGroups(nextGroups);
          reconcile(new Map(), nextGroups);
        },
      },
    ]);
  };

  // ── Render ──────────────────────────────────────────────────────────────

  let maxX = 0;
  let maxY = 0;
  for (const c of cards) {
    const p = posOf(c.id);
    maxX = Math.max(maxX, p.x + CARD_W);
    maxY = Math.max(maxY, p.y + CARD_H);
  }
  for (const g of groups) {
    const r = rectOf(g);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  // While something is carried there is spare board past the last card, for
  // the edge scroll to move into; it goes again once the card is put down.
  const room = moving || resizing ? DRAG_ROOM : 0;
  const canvasW = Math.max(1100, maxX + 320) + room;
  const canvasH = Math.max(640, maxY + 240) + room;
  contentSize.current = { w: canvasW * zoom, h: canvasH * zoom };

  const groupNames = new Map(groups.map(g => [g.id, g.name]));
  const shown = visible ? cards.filter(visible) : cards;
  const lift = { transform: offset.getTranslateTransform() };

  /** Where a card sits, its group and the colour of its top edge. */
  const cardLook = (card: BoardCard) => {
    const groupId = places.get(card.id)?.groupId ?? null;
    const accent = groupId ? GROUP_HEX[groups.find(g => g.id === groupId)?.color ?? 'gold'] : GOLD;
    return { p: posOf(card.id), groupId, accent };
  };

  const cardFace = (card: BoardCard, groupId: string | null) => {
    const links = card.note ? linksByNote.get(card.note.id) ?? [] : [];
    // A kept passage with the Cabinet's question: the quote gives up lines so
    // the question, who asks it and Answer fit the card.
    const asked = card.note?.kind === 'quote' && !!card.note.question;
    return (
      <>
        <View style={styles.cardMeta}>
          <Text style={styles.cardKind} numberOfLines={1}>
            {CARD_KIND_LABEL[card.kind].toUpperCase()}
            {groupId && groupNames.get(groupId) ? (
              <Text style={{ color: MUTED }}> · {groupNames.get(groupId)}</Text>
            ) : null}
          </Text>
          {card.note?.page != null ? <Text style={styles.cardPage}>p. {card.note.page}</Text> : null}
        </View>

        {card.note ? (
          <>
            {card.note.body ? (
              card.note.kind === 'quote' ? (
                <View style={styles.quoteRule}>
                  <Text style={styles.quoteText} numberOfLines={asked ? (allBooks ? 1 : 2) : allBooks ? 4 : 5}>{card.note.body}</Text>
                </View>
              ) : (
                <Text style={styles.bodyText} numberOfLines={allBooks ? 4 : 5}>{card.note.body}</Text>
              )
            ) : (
              <Text style={styles.emptyBody}>No words yet</Text>
            )}
            {asked ? <Text style={styles.question} numberOfLines={2}>{card.note.question}</Text> : null}
            <View style={{ flex: 1 }} />
            {asked ? (
              <>
                {allBooks ? (
                  <Text style={styles.bookLine} numberOfLines={1}>
                    {card.note.book_title}
                    {links.length > 0 ? <Text style={{ color: GOLD }}> · ↳ {links.length}</Text> : null}
                  </Text>
                ) : null}
                <View
                  style={styles.answerRow}
                  onLayout={ev => answerTop.set(card.id, ev.nativeEvent.layout.y)}
                >
                  <Text style={styles.asker} numberOfLines={1}>{card.note.question_counselor_name || 'Your Cabinet'}</Text>
                  {!allBooks && links.length > 0 ? <Text style={styles.linkCount}>↳ {links.length}</Text> : null}
                  <View style={styles.answerPill}>
                    <Text style={styles.answerText}>{openingId === card.note.id ? 'OPENING…' : 'ANSWER'}</Text>
                  </View>
                </View>
              </>
            ) : allBooks ? (
              <Text style={styles.bookLine} numberOfLines={1}>
                {card.note.book_title}
                {links.length > 0 ? <Text style={{ color: GOLD }}> · ↳ {links.length}</Text> : null}
              </Text>
            ) : links.length > 0 ? (
              <View style={styles.pills}>
                {links.slice(0, 2).map(c => (
                  <Text key={c.id} style={styles.pill} numberOfLines={1}>↳ {otherSide(c, bookKey).title}</Text>
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        {card.connection ? (() => {
          const c = card.connection;
          const fromHere = c.from_book_key === bookKey;
          const other = otherSide(c, bookKey);
          return (
            <>
              {allBooks ? (
                <>
                  <Text style={styles.connTitle} numberOfLines={1}>{c.from_book_title}</Text>
                  <Text style={styles.connTitle} numberOfLines={1}>↳ {c.to_book_title}</Text>
                </>
              ) : (
                <Text style={styles.connTitle} numberOfLines={1}>↳ {other.title}</Text>
              )}
              {c.note ? (
                <Text style={styles.connNote} numberOfLines={2}>
                  {allBooks ? 'Your ' : fromHere ? 'From your ' : `From ${other.title}, your `}
                  {c.note.kind}
                  {c.note.page != null ? ` on p. ${c.note.page}` : ''}
                  {c.note.body ? `: ${c.note.body}` : ''}
                </Text>
              ) : null}
              {c.comment ? (
                <Text style={styles.connComment} numberOfLines={c.note ? (allBooks ? 1 : 2) : allBooks ? 3 : 4}>
                  {c.comment}
                </Text>
              ) : null}
            </>
          );
        })() : null}
      </>
    );
  };

  // A card picked up on its own is drawn by the lifted copy below, on top of
  // the board, while the card itself stays where it is with nothing showing.
  // Raising the card itself (zIndex) would move its view to the end of the
  // board, and on iOS a view that moves while a finger is on it loses the
  // touch, which ended every drag the moment it began.
  const alone = moving && !moving.groupId ? cards.find(c => moving.ids.has(c.id)) ?? null : null;

  const renderCard = (card: BoardCard) => {
    const { p, groupId, accent } = cardLook(card);
    const withGroup = !!moving?.groupId && moving.ids.has(card.id);
    return (
      <GestureDetector key={card.id} gesture={gestureFor({ type: 'card', id: card.id })}>
        <Animated.View
          style={[
            styles.card,
            { left: p.x, top: p.y, borderTopColor: accent },
            alone?.id === card.id && styles.cardHidden,
            withGroup && lift,
          ]}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${CARD_KIND_LABEL[card.kind]}. Tap to open, hold to move.`}
          accessibilityHint={card.note?.question ? `${card.note.question_counselor_name || 'Your Cabinet'} asks: ${card.note.question}` : undefined}
          accessibilityActions={card.note?.question ? [{ name: 'answer', label: 'Answer in the Cabinet' }] : undefined}
          onAccessibilityAction={ev => {
            if (ev.nativeEvent.actionName === 'answer' && card.note) void answer(card.note);
          }}
        >
          {cardFace(card, groupId)}
        </Animated.View>
      </GestureDetector>
    );
  };

  const renderLifted = (card: BoardCard) => {
    const { p, groupId, accent } = cardLook(card);
    return (
      <Animated.View
        key="lifted"
        pointerEvents="none"
        style={[styles.card, { left: p.x, top: p.y, borderTopColor: accent }, styles.cardLifted, lift]}
      >
        {cardFace(card, groupId)}
      </Animated.View>
    );
  };

  const renderGroup = (g: BoardGroup) => {
    const r = rectOf(g);
    const hex = GROUP_HEX[g.color] ?? GOLD;
    return (
      <Animated.View
        key={g.id}
        style={[
          styles.group,
          {
            left: r.x,
            top: r.y,
            width: r.w,
            height: r.h,
            backgroundColor: `${hex}14`,
            borderColor: `${hex}88`,
          },
          moving?.groupId === g.id && lift,
        ]}
      >
        <GestureDetector gesture={gestureFor({ type: 'group', id: g.id })}>
          <View style={styles.groupHeader} accessible accessibilityRole="button" accessibilityLabel={`Group ${g.name}. Tap to rename, hold to move.`}>
            <View style={[styles.groupDot, { backgroundColor: hex }]} />
            <Text style={[styles.groupName, { color: hex }]} numberOfLines={1}>{g.name.toUpperCase()}</Text>
            <Text style={styles.groupCount}>{shown.filter(c => places.get(c.id)?.groupId === g.id).length}</Text>
          </View>
        </GestureDetector>
        <GestureDetector gesture={gestureFor({ type: 'resize', id: g.id })}>
          <View style={styles.resizeHandle} accessibilityLabel="Hold and drag to resize the group">
            <View style={[styles.resizeMark, { borderColor: hex }]} />
          </View>
        </GestureDetector>
      </Animated.View>
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.toolbar}>
        <TouchableOpacity style={styles.toolBtn} onPress={newGroup} accessibilityLabel="Add a group">
          <Text style={styles.toolBtnText}>+ GROUP</Text>
        </TouchableOpacity>
        <Text style={styles.hint} numberOfLines={2}>Hold a card to move it. Drop it in a group to add it. Pinch to zoom.</Text>
        <View style={styles.zoom}>
          <TouchableOpacity onPress={() => stepZoom(-1)} hitSlop={8} disabled={zoom <= ZOOMS[0]} accessibilityLabel="Zoom out">
            <Text style={[styles.zoomText, zoom <= ZOOMS[0] && { opacity: 0.35 }]}>−</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => stepZoom(1)} hitSlop={8} disabled={zoom >= ZOOMS[ZOOMS.length - 1]} accessibilityLabel="Zoom in">
            <Text style={[styles.zoomText, zoom >= ZOOMS[ZOOMS.length - 1] && { opacity: 0.35 }]}>+</Text>
          </TouchableOpacity>
        </View>
      </View>
      {!canSave && (
        <Text style={styles.warn}>The board can't save yet, so arrangements here last until you leave the page.</Text>
      )}

      <GestureDetector gesture={pinchGesture}>
      <View
        ref={frameRef}
        style={styles.frame}
        collapsable={false}
        onLayout={e => { frameSize.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}
      >
        <ScrollView
          ref={vScroll}
          style={{ flex: 1 }}
          scrollEnabled={!moving && !resizing && !pinching}
          onScroll={onScrollY}
          scrollEventThrottle={16}
          nestedScrollEnabled
        >
          <ScrollView
            ref={hScroll}
            horizontal
            scrollEnabled={!moving && !resizing && !pinching}
            onScroll={onScrollX}
            scrollEventThrottle={16}
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
          >
            <View style={{ width: canvasW * zoom, height: canvasH * zoom }}>
              <Animated.View
                style={{
                  width: canvasW,
                  height: canvasH,
                  transformOrigin: 'top left',
                  transform: [{ translateX: shiftX }, { translateY: shiftY }, { scale: scaleAnim }],
                }}
              >
                {shown.length === 0 && groups.length === 0 && (
                  <Text style={[styles.empty, { left: BOARD_PAD, top: BOARD_PAD }]}>
                    {cards.length > 0
                      ? 'No cards match these filters.'
                      : allBooks
                        ? 'No notes yet. Open a book from Focus and keep a quote, an idea or a page, and it shows up here.'
                        : 'Nothing on the board yet. Add a quote, an idea or a page, and it lands here as a card.'}
                  </Text>
                )}
                {groups.map(renderGroup)}
                {shown.map(renderCard)}
                {alone ? renderLifted(alone) : null}
              </Animated.View>
            </View>
          </ScrollView>
        </ScrollView>
      </View>
      </GestureDetector>

      {/* Group: name, colour, remove */}
      <Modal visible={!!editGroup} transparent animationType="slide" onRequestClose={closeGroup}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Group</Text>
              <TextInput
                style={styles.modalInput}
                value={groupName}
                onChangeText={setGroupName}
                placeholder="Name"
                placeholderTextColor="#888"
                returnKeyType="done"
                onSubmitEditing={closeGroup}
              />
              <View style={styles.swatches}>
                {GROUP_COLORS.map(c => (
                  <TouchableOpacity
                    key={c}
                    onPress={() => recolorGroup(c)}
                    style={[styles.swatch, { backgroundColor: GROUP_HEX[c] }, editGroup?.color === c && styles.swatchOn]}
                    accessibilityLabel={`Colour ${c}`}
                  />
                ))}
              </View>
              <View style={styles.modalButtons}>
                <TouchableOpacity style={styles.modalRemove} onPress={removeGroup}>
                  <Text style={styles.modalRemoveText}>Remove group</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalSave} onPress={closeGroup}>
                  <Text style={styles.modalSaveText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  toolBtn: {
    borderWidth: 1, borderColor: 'rgba(201,168,76,0.35)', borderRadius: 14,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  toolBtnText: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  hint: { flex: 1, color: MUTED, fontSize: 11, lineHeight: 15 },
  zoom: { flexDirection: 'row', gap: 14, paddingHorizontal: 4 },
  zoomText: { color: GOLD, fontSize: 22, fontWeight: '600', lineHeight: 24 },
  warn: { color: '#e0b070', fontSize: 11, marginBottom: 6 },
  frame: {
    flex: 1, borderRadius: 12, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', backgroundColor: 'rgba(0,0,0,0.18)',
  },
  empty: { position: 'absolute', width: 700, color: MUTED, fontStyle: 'italic', fontSize: 18, lineHeight: 26 },
  group: { position: 'absolute', zIndex: 1, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed' },
  groupHeader: { height: HEADER_H, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  groupDot: { width: 12, height: 12, borderRadius: 6 },
  groupName: { flex: 1, fontSize: 14, fontWeight: '700', letterSpacing: 1.2 },
  groupCount: { color: MUTED, fontSize: 13 },
  resizeHandle: { position: 'absolute', right: 0, bottom: 0, width: 44, height: 44 },
  resizeMark: { position: 'absolute', right: 8, bottom: 8, width: 14, height: 14, borderRightWidth: 2, borderBottomWidth: 2 },
  card: {
    position: 'absolute', width: CARD_W, height: CARD_H, zIndex: 2,
    backgroundColor: '#16213e', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', borderTopWidth: 3,
  },
  cardHidden: { opacity: 0 },
  cardLifted: {
    zIndex: 50, elevation: 8,
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 8 },
  },
  cardMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  cardKind: { flex: 1, color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  cardPage: { color: GOLD, fontSize: 13, fontWeight: '700' },
  quoteRule: { borderLeftWidth: 2, borderLeftColor: GOLD, paddingLeft: 8 },
  quoteText: { color: '#e0d5b5', fontStyle: 'italic', fontSize: 15, lineHeight: 20 },
  bodyText: { color: '#e0e0e0', fontSize: 14, lineHeight: 19 },
  emptyBody: { color: MUTED, fontStyle: 'italic', fontSize: 13 },
  bookLine: { color: TEXT, fontSize: 13, paddingTop: 4 },
  pills: { flexDirection: 'row', gap: 6, overflow: 'hidden', paddingTop: 4 },
  pill: {
    color: GOLD, fontSize: 12, maxWidth: 110, backgroundColor: 'rgba(201,168,76,0.1)',
    borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden',
  },
  question: { color: TEXT, fontSize: 13, lineHeight: 18, marginTop: 6 },
  answerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  asker: { flex: 1, color: 'rgba(201,168,76,0.75)', fontSize: 10, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase' },
  linkCount: { color: GOLD, fontSize: 12 },
  answerPill: { backgroundColor: GOLD, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 12 },
  answerText: { color: '#1a1a2e', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  connTitle: { color: TEXT, fontSize: 15, fontWeight: '600' },
  connNote: { color: '#e0d5b5', fontSize: 13, lineHeight: 18, marginTop: 4 },
  connComment: { color: '#b8bec6', fontStyle: 'italic', fontSize: 13, lineHeight: 18, marginTop: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 22, paddingBottom: 34,
  },
  modalTitle: { color: GOLD, fontSize: 18, fontWeight: '700', marginBottom: 14 },
  modalInput: {
    backgroundColor: '#1a1a2e', color: '#fff', borderRadius: 10, padding: 12,
    fontSize: 15, marginBottom: 14, borderWidth: 1, borderColor: 'rgba(201,168,76,0.2)',
  },
  swatches: { flexDirection: 'row', gap: 14, marginBottom: 8 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: '#fff' },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  modalRemove: {
    flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center',
    borderWidth: 1, borderColor: '#5a2a2a',
  },
  modalRemoveText: { color: '#ff6b6b', fontSize: 15, fontWeight: '600' },
  modalSave: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center', backgroundColor: GOLD },
  modalSaveText: { color: '#1a1a2e', fontSize: 15, fontWeight: '700' },
});
