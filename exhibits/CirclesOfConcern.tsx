// The Circles of Concern, drawn in the phone app.
//
// A native exhibit (see exhibits/registry.ts): it keeps the visitor's circles
// in their own account, which a web_embed cannot reach. The web app draws the
// same piece at web/src/exhibits/CirclesOfConcern.tsx; the content, the rules
// for changing the circles and the storage live in the mirrored lib/circles.ts,
// so the two drawings differ only in how they draw.
//
// Three things the visitor does, in order: places the people in their life in
// Hierocles' rings, draws one of them a ring inward for the week, and keeps it,
// which happens by itself once they are signed in.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    type GestureResponderEvent,
    type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
    CENTRE,
    DRAW_INWARD,
    DRAW_INWARD_PRACTICE,
    EMPTY_CIRCLES,
    EPICTETUS_CITATION,
    EPICTETUS_PASSAGE,
    HIEROCLES_CITATION,
    MARCUS_CITATION,
    MARCUS_PASSAGE,
    MAX_INTENTION_CHARS,
    MAX_NAME_CHARS,
    RINGS,
    addPerson,
    drawInward,
    drawable,
    earlier,
    letGo,
    loadCircles,
    peopleIn,
    removePerson,
    ringOf,
    saveCircles,
    thisWeek,
    type Circles,
    type RingIndex,
} from '@/lib/circles';

const GOLD = '#c9a84c';
const CARD = '#16213e';
const WARM = '#e0d5b5';
const BODY = '#e0e0e0';
const MUTED = '#888';
const FAINT = '#555';

type SaveState = 'loading' | 'anonymous' | 'saved' | 'saving' | 'failed' | 'unreadable';

// The diagram: the centre takes this share of the width, the six rings
// share the rest equally.
const CENTRE_SHARE = 0.2;
const MAX_DOTS = 24;

function radiusOf(size: number, ring: number): number {
    return (size * (CENTRE_SHARE + (ring * (1 - CENTRE_SHARE)) / RINGS.length)) / 2;
}

export default function CirclesOfConcern() {
    const [circles, setCircles] = useState<Circles>(EMPTY_CIRCLES);
    const [userId, setUserId] = useState<string | null>(null);
    const [save, setSave] = useState<SaveState>('loading');
    const [selected, setSelected] = useState<RingIndex>(1);
    const [draft, setDraft] = useState('');
    const [picked, setPicked] = useState<string | null>(null);
    const [intention, setIntention] = useState('');
    const [size, setSize] = useState(0);
    const dirty = useRef(false);

    // Load once. A failed read leaves saving off, so empty circles on screen
    // can never be written over circles that are really there.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const loaded = await loadCircles();
                if (cancelled) return;
                if (!loaded) { setSave('anonymous'); return; }
                setUserId(loaded.userId);
                setCircles(loaded.circles);
                setSave('saved');
            } catch {
                if (!cancelled) setSave('unreadable');
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const persist = useCallback(async (value: Circles) => {
        if (!userId) return;
        setSave('saving');
        try {
            await saveCircles(userId, value);
            setSave('saved');
        } catch {
            setSave('failed');
        }
    }, [userId]);

    // Save a moment after the last change.
    useEffect(() => {
        if (!dirty.current || !userId) return;
        const t = setTimeout(() => { dirty.current = false; persist(circles); }, 700);
        return () => clearTimeout(t);
    }, [circles, userId, persist]);

    const change = useCallback((next: Circles) => {
        if (next === circles) return;
        dirty.current = true;
        setCircles(next);
    }, [circles]);

    const add = () => {
        const next = addPerson(circles, draft, selected);
        if (next !== circles) { change(next); setDraft(''); }
    };

    const week = useMemo(() => thisWeek(circles), [circles]);
    const past = useMemo(() => earlier(circles).slice(0, 5), [circles]);
    const candidates = useMemo(() => drawable(circles), [circles]);
    const drawnIds = useMemo(() => new Set(week.map(d => d.personId)), [week]);
    const pickedPerson = candidates.find(p => p.id === picked) ?? null;

    const draw = () => {
        if (!pickedPerson) return;
        change(drawInward(circles, pickedPerson.id, intention));
        setPicked(null);
        setIntention('');
    };

    // A tap on the diagram selects the ring under the finger.
    const onDiagramPress = (e: GestureResponderEvent) => {
        if (!size) return;
        const dx = e.nativeEvent.locationX - size / 2;
        const dy = e.nativeEvent.locationY - size / 2;
        const d = Math.sqrt(dx * dx + dy * dy);
        for (const r of RINGS) {
            if (d <= radiusOf(size, r.index) && d > radiusOf(size, r.index - 1)) {
                setSelected(r.index);
                return;
            }
        }
    };

    const ring = ringOf(selected)!;

    return (
        <View>
            <Text style={s.lede}>
                Place the people in your life where they stand now. Hierocles has no ring for friends: put
                each one where they actually are.
            </Text>

            {/* The diagram. */}
            <View
                style={s.diagramWrap}
                onLayout={(e: LayoutChangeEvent) => setSize(Math.min(e.nativeEvent.layout.width, 340))}
            >
                {size > 0 && (
                    <Pressable onPress={onDiagramPress} style={{ width: size, height: size }}>
                        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                            {[...RINGS].reverse().map(r => {
                                const rad = radiusOf(size, r.index);
                                const on = r.index === selected;
                                return (
                                    <View
                                        key={r.index}
                                        style={[
                                            s.ring,
                                            {
                                                width: rad * 2, height: rad * 2, borderRadius: rad,
                                                left: size / 2 - rad, top: size / 2 - rad,
                                                borderColor: on ? GOLD : 'rgba(201,168,76,0.27)',
                                                backgroundColor: on ? 'rgba(201,168,76,0.07)' : CARD,
                                            },
                                        ]}
                                    />
                                );
                            })}
                            <View
                                style={[
                                    s.centre,
                                    {
                                        width: radiusOf(size, 0) * 2, height: radiusOf(size, 0) * 2,
                                        borderRadius: radiusOf(size, 0),
                                        left: size / 2 - radiusOf(size, 0), top: size / 2 - radiusOf(size, 0),
                                    },
                                ]}
                            >
                                <Text style={s.centreText}>{CENTRE.name}</Text>
                            </View>
                            {RINGS.map(r => {
                                const here = peopleIn(circles, r.index).slice(0, MAX_DOTS);
                                const mid = (radiusOf(size, r.index) + radiusOf(size, r.index - 1)) / 2;
                                return here.map((p, i) => {
                                    const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(here.length, 1) + r.index * 0.4;
                                    const drawn = drawnIds.has(p.id);
                                    const dot = drawn ? 10 : 7;
                                    return (
                                        <View
                                            key={p.id}
                                            style={[
                                                s.dot,
                                                {
                                                    width: dot, height: dot, borderRadius: dot / 2,
                                                    left: size / 2 + mid * Math.cos(a) - dot / 2,
                                                    top: size / 2 + mid * Math.sin(a) - dot / 2,
                                                    backgroundColor: drawn ? GOLD : 'rgba(201,168,76,0.53)',
                                                },
                                            ]}
                                        />
                                    );
                                });
                            })}
                        </View>
                    </Pressable>
                )}
            </View>

            {/* The rings, one row each. The selected one opens. */}
            <View style={s.list}>
                {RINGS.map(r => {
                    const on = r.index === selected;
                    const here = peopleIn(circles, r.index);
                    return (
                        <View key={r.index} style={[s.row, on && s.rowOn]}>
                            <TouchableOpacity onPress={() => setSelected(r.index)} activeOpacity={0.8} style={s.rowHead}>
                                <Text style={s.rowNumber}>{r.index}</Text>
                                <Text style={[s.rowName, on && { color: GOLD }]}>{r.name}</Text>
                                <Text style={s.rowCount}>{here.length || ''}</Text>
                            </TouchableOpacity>
                            {on && (
                                <View style={s.rowBody}>
                                    <Text style={s.gloss}>{ring.gloss}</Text>
                                    <Text style={s.hierocles}>{ring.hierocles}</Text>
                                    {here.length > 0 && (
                                        <View style={s.chips}>
                                            {here.map(p => (
                                                <View key={p.id} style={[s.chip, drawnIds.has(p.id) && s.chipDrawn]}>
                                                    <Text style={s.chipText}>{p.name}</Text>
                                                    <TouchableOpacity
                                                        onPress={() => change(removePerson(circles, p.id))}
                                                        hitSlop={8}
                                                        accessibilityLabel={`Remove ${p.name}`}
                                                    >
                                                        <Ionicons name="close" size={13} color={MUTED} />
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                    <View style={s.addRow}>
                                        <TextInput
                                            value={draft}
                                            onChangeText={setDraft}
                                            onSubmitEditing={add}
                                            placeholder="Add a name"
                                            placeholderTextColor={FAINT}
                                            maxLength={MAX_NAME_CHARS}
                                            returnKeyType="done"
                                            style={s.input}
                                        />
                                        <TouchableOpacity
                                            onPress={add}
                                            disabled={!draft.trim()}
                                            style={[s.addButton, !draft.trim() && { opacity: 0.5 }]}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={s.addButtonText}>Add</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}
                        </View>
                    );
                })}
            </View>
            <Text style={s.citation}>{HIEROCLES_CITATION}</Text>

            {/* Drawing inward. */}
            <View style={s.section}>
                <Text style={s.kicker}>Draw one inward</Text>
                <Text style={s.body}>{DRAW_INWARD}</Text>
                <Text style={[s.body, { marginTop: 8 }]}>{DRAW_INWARD_PRACTICE}</Text>

                {candidates.length === 0 ? (
                    <Text style={s.empty}>Place someone beyond your household, then draw them one ring in.</Text>
                ) : (
                    <>
                        <Text style={s.prompt}>Who will you draw in this week?</Text>
                        <View style={s.chips}>
                            {candidates.map(p => (
                                <TouchableOpacity
                                    key={p.id}
                                    onPress={() => setPicked(picked === p.id ? null : p.id)}
                                    style={[s.chip, picked === p.id && s.chipPicked]}
                                    activeOpacity={0.8}
                                >
                                    <Text style={s.chipText}>{p.name}</Text>
                                    <Text style={s.chipMeta}>{ringOf(p.ring)?.name}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        {pickedPerson && (
                            <View style={s.drawCard}>
                                <Text style={s.drawLine}>
                                    Treat {pickedPerson.name} as one of your {ringOf(pickedPerson.ring - 1)?.name.toLowerCase()}.
                                </Text>
                                <TextInput
                                    value={intention}
                                    onChangeText={setIntention}
                                    placeholder="One thing you will do, if you like"
                                    placeholderTextColor={FAINT}
                                    maxLength={MAX_INTENTION_CHARS}
                                    multiline
                                    style={[s.input, s.intention]}
                                />
                                <TouchableOpacity onPress={draw} style={s.primary} activeOpacity={0.85}>
                                    <Text style={s.primaryText}>Draw inward</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </>
                )}

                {week.length > 0 && (
                    <View style={{ marginTop: 18 }}>
                        <Text style={s.kickerDim}>This week</Text>
                        {week.map(d => (
                            <View key={d.id} style={s.drawn}>
                                <Text style={s.drawnName}>{d.name}</Text>
                                <Text style={s.drawnMove}>
                                    From {ringOf(d.from)?.name.toLowerCase()} to {ringOf(d.to)?.name.toLowerCase()}
                                </Text>
                                {d.intention ? <Text style={s.drawnIntention}>{d.intention}</Text> : null}
                                <TouchableOpacity onPress={() => change(letGo(circles, d.id))} hitSlop={6}>
                                    <Text style={s.letGo}>Let go</Text>
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                )}

                {past.length > 0 && (
                    <View style={{ marginTop: 14 }}>
                        <Text style={s.kickerDim}>Earlier</Text>
                        {past.map(d => (
                            <Text key={d.id} style={s.pastLine}>
                                {d.name} · {ringOf(d.from)?.name.toLowerCase()} to {ringOf(d.to)?.name.toLowerCase()} ·{' '}
                                {new Date(d.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                            </Text>
                        ))}
                    </View>
                )}
            </View>

            {/* Two Stoics on the same picture, verbatim. */}
            <View style={s.section}>
                <View style={s.quote}>
                    <Text style={s.quoteText}>{EPICTETUS_PASSAGE}</Text>
                    <Text style={s.quoteCite}>{EPICTETUS_CITATION}</Text>
                </View>
                <View style={[s.quote, { marginTop: 16 }]}>
                    <Text style={s.quoteText}>{MARCUS_PASSAGE}</Text>
                    <Text style={s.quoteCite}>{MARCUS_CITATION}</Text>
                </View>
            </View>

            <SaveNote state={save} onRetry={() => persist(circles)} />
        </View>
    );
}

function SaveNote({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
    const text: Record<SaveState, string> = {
        loading: 'Opening your circles...',
        anonymous: 'Sign in to keep your circles. Until then they stay on this screen.',
        saved: 'Kept in your account. Only you and your Cabinet can see them.',
        saving: 'Keeping...',
        failed: 'Your circles could not be kept just now. They are still here.',
        unreadable: 'Your saved circles could not be opened, so nothing here will be kept. Come back to them later.',
    };
    return (
        <View style={s.saveNote}>
            <Ionicons
                name={state === 'saved' ? 'lock-closed-outline' : state === 'failed' || state === 'unreadable' ? 'alert-circle-outline' : 'ellipse-outline'}
                size={13}
                color={state === 'failed' || state === 'unreadable' ? '#ff4444' : MUTED}
            />
            <Text style={s.saveText}>{text[state]}</Text>
            {state === 'failed' && (
                <TouchableOpacity onPress={onRetry} hitSlop={6}>
                    <Text style={s.retry}>Try again</Text>
                </TouchableOpacity>
            )}
        </View>
    );
}

const s = StyleSheet.create({
    lede: { color: BODY, fontSize: 14, lineHeight: 22, marginBottom: 16 },

    diagramWrap: { alignItems: 'center', marginBottom: 18 },
    ring: { position: 'absolute', borderWidth: 1 },
    centre: {
        position: 'absolute', alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(201,168,76,0.13)', borderWidth: 1, borderColor: GOLD,
    },
    centreText: { color: GOLD, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
    dot: { position: 'absolute' },

    list: { borderTopWidth: 1, borderTopColor: 'rgba(201,168,76,0.13)' },
    row: { borderBottomWidth: 1, borderBottomColor: 'rgba(201,168,76,0.13)' },
    rowOn: { backgroundColor: 'rgba(201,168,76,0.05)' },
    rowHead: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 4 },
    rowNumber: { color: FAINT, fontSize: 12, fontWeight: '700', width: 22 },
    rowName: { color: WARM, fontSize: 15, fontWeight: '600', flex: 1 },
    rowCount: { color: MUTED, fontSize: 13 },
    rowBody: { paddingHorizontal: 4, paddingBottom: 16 },
    gloss: { color: BODY, fontSize: 14, lineHeight: 21 },
    hierocles: { color: MUTED, fontSize: 13, lineHeight: 20, fontStyle: 'italic', marginTop: 6 },

    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    chip: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 11, paddingVertical: 7, borderRadius: 2,
        backgroundColor: CARD, borderWidth: 1, borderColor: 'rgba(201,168,76,0.27)',
    },
    chipDrawn: { borderColor: GOLD },
    chipPicked: { borderColor: GOLD, backgroundColor: 'rgba(201,168,76,0.13)' },
    chipText: { color: WARM, fontSize: 13 },
    chipMeta: { color: MUTED, fontSize: 11 },

    addRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
    input: {
        flex: 1, color: '#fff', fontSize: 14, paddingHorizontal: 12, paddingVertical: 10,
        borderRadius: 2, borderWidth: 1, borderColor: 'rgba(201,168,76,0.27)', backgroundColor: CARD,
    },
    addButton: {
        paddingHorizontal: 16, justifyContent: 'center', borderRadius: 2,
        borderWidth: 1, borderColor: 'rgba(201,168,76,0.53)', backgroundColor: 'rgba(201,168,76,0.13)',
    },
    addButtonText: { color: GOLD, fontSize: 14, fontWeight: '600' },

    citation: { color: GOLD, fontSize: 12, fontWeight: '600', marginTop: 10 },

    section: { marginTop: 28 },
    kicker: { color: GOLD, fontSize: 10, fontWeight: '700', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 10 },
    kickerDim: { color: 'rgba(201,168,76,0.53)', fontSize: 10, fontWeight: '700', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 },
    body: { color: BODY, fontSize: 14, lineHeight: 22 },
    prompt: { color: WARM, fontSize: 15, fontWeight: '600', marginTop: 18 },
    empty: { color: MUTED, fontSize: 13, lineHeight: 20, fontStyle: 'italic', marginTop: 16, textAlign: 'center' },

    drawCard: {
        marginTop: 14, padding: 14, borderRadius: 2,
        borderLeftWidth: 3, borderLeftColor: GOLD, backgroundColor: CARD,
    },
    drawLine: { color: WARM, fontSize: 15, lineHeight: 22, marginBottom: 12 },
    intention: { flex: 0, minHeight: 64, textAlignVertical: 'top' },
    primary: { marginTop: 12, paddingVertical: 14, borderRadius: 2, backgroundColor: GOLD, alignItems: 'center' },
    primaryText: { color: '#1a1a2e', fontSize: 15, fontWeight: '700' },

    drawn: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(201,168,76,0.13)' },
    drawnName: { color: '#fff', fontSize: 15, fontWeight: '600' },
    drawnMove: { color: MUTED, fontSize: 12, marginTop: 2 },
    drawnIntention: { color: WARM, fontSize: 14, lineHeight: 21, fontStyle: 'italic', marginTop: 6 },
    letGo: { color: MUTED, fontSize: 12, marginTop: 8 },
    pastLine: { color: MUTED, fontSize: 13, lineHeight: 21 },

    quote: { borderLeftWidth: 3, borderLeftColor: GOLD, paddingLeft: 14 },
    quoteText: { color: '#e8e0d0', fontSize: 14, lineHeight: 22, fontStyle: 'italic' },
    quoteCite: { color: GOLD, fontSize: 12, fontWeight: '600', marginTop: 8 },

    saveNote: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 26, flexWrap: 'wrap' },
    saveText: { color: MUTED, fontSize: 12, flexShrink: 1 },
    retry: { color: GOLD, fontSize: 12, fontWeight: '600' },
});
