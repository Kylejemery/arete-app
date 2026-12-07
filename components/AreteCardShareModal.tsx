import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import ViewShot, { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import {
  ARETE_LETTERS,
  CARD_SIZE,
  cardProgress,
  isMarked,
  type CardSquare,
} from '@/lib/areteCard';

/**
 * The Arete card as an image to post at New Year's: the year, A R E T E and
 * the 25 squares, drawn at 4:5 (Instagram's portrait shape) and handed to the
 * system share sheet, where the reader can post it or Save Image to Photos.
 * Only what the card shows goes on it: no name, email or link. "Squares only"
 * leaves the goals' words off for someone who wants to keep them private.
 *
 * Uses react-native-view-shot and expo-sharing, which build 107 already has
 * (ShareQuoteModal), so this ships as an update with no new build. The web
 * twin is web/src/lib/areteCardImage.ts; keep the two looking alike.
 *
 * Everything is laid out on a 1080 by 1350 design and scaled by k to the
 * width shown, so the picture looks the same on every phone.
 */

const GOLD = '#c9a84c';
const GOLD_LIGHT = '#f3d98b';
const INK = '#0f1724';
const TEXT = '#e6eef8';
const MUTED = '#8b90a0';
const BG = '#1a1a2e';
const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const DESIGN_W = 1080;
const DESIGN_H = 1350;
const PAD = 72;
const GAP = 12;
const CELL = (DESIGN_W - PAD * 2 - GAP * (CARD_SIZE - 1)) / CARD_SIZE;

function progressLine(squares: CardSquare[]): string | null {
  const p = cardProgress(squares);
  if (p.full) return 'Full card';
  if (p.done === 0) return null;
  const aretes = p.lines.length;
  return `${p.done} of ${p.goals} done${aretes > 0 ? ` · ${aretes} ${aretes === 1 ? 'Arete' : 'Aretes'}` : ''}`;
}

export default function AreteCardShareModal({
  visible,
  onClose,
  squares,
  year,
}: {
  visible: boolean;
  onClose: () => void;
  squares: CardSquare[];
  year: number;
}) {
  const { width } = useWindowDimensions();
  const cardRef = useRef<any>(null);
  const [showGoals, setShowGoals] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);

  // Shown at up to 360 points wide, which a 3x screen captures at 1080 pixels.
  const w = Math.min(360, width - 40);
  const k = w / DESIGN_W;
  const progress = useMemo(() => cardProgress(squares), [squares]);
  const line = useMemo(() => progressLine(squares), [squares]);

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    setFailed(false);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: `My ${year} Arete card`,
        });
      } else {
        setFailed(true);
      }
    } catch (e) {
      console.warn('[arete-card-share] failed:', (e as Error)?.message);
      setFailed(true);
    } finally {
      setSharing(false);
    }
  };

  const s = (n: number) => n * k;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={{ width: w }}>
          {/* The picture that gets captured */}
          <ViewShot ref={cardRef} style={{ width: w, height: w * (DESIGN_H / DESIGN_W) }}>
            <View
              collapsable={false}
              style={{
                flex: 1,
                backgroundColor: BG,
                paddingHorizontal: s(PAD),
                paddingTop: s(66),
              }}
            >
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: s(28),
                  left: s(28),
                  right: s(28),
                  bottom: s(28),
                  borderRadius: s(30),
                  borderWidth: Math.max(1, s(2)),
                  borderColor: 'rgba(201,168,76,0.35)',
                }}
              />

              <Text style={{ color: GOLD, fontFamily: MONO, fontWeight: '700', fontSize: s(22), lineHeight: s(28), letterSpacing: s(5) }}>
                THE ARETE CARD
              </Text>

              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: s(8) }}>
                <Text style={{ color: TEXT, fontFamily: SERIF, fontWeight: '600', fontSize: s(84), lineHeight: s(94), marginLeft: -s(3) }}>
                  {year}
                </Text>
                {line ? (
                  <Text style={{ color: GOLD, fontFamily: MONO, fontWeight: '700', fontSize: s(22), letterSpacing: s(3), marginBottom: s(16) }}>
                    {line.toUpperCase()}
                  </Text>
                ) : (
                  <Text style={{ color: GOLD, fontFamily: SERIF, fontStyle: 'italic', fontSize: s(34), marginBottom: s(12) }}>
                    A year of excellence.
                  </Text>
                )}
              </View>

              <View style={{ flexDirection: 'row', marginTop: s(20), marginBottom: s(10) }}>
                {ARETE_LETTERS.map((l, i) => (
                  <Text
                    key={i}
                    style={{
                      width: s(CELL),
                      marginLeft: i === 0 ? 0 : s(GAP),
                      textAlign: 'center',
                      color: GOLD,
                      fontFamily: SERIF,
                      fontWeight: '600',
                      fontSize: s(64),
                      lineHeight: s(74),
                    }}
                  >
                    {l}
                  </Text>
                ))}
              </View>

              {Array.from({ length: CARD_SIZE }, (_, r) => (
                <View key={r} style={{ flexDirection: 'row', marginTop: r === 0 ? 0 : s(GAP) }}>
                  {squares.slice(r * CARD_SIZE, r * CARD_SIZE + CARD_SIZE).map((sq, c) => {
                    const marked = isMarked(sq);
                    const done = marked && !sq.is_free;
                    const lined = progress.inLine.has(sq.position);
                    const empty = !sq.body.trim();
                    return (
                      <View
                        key={sq.position}
                        style={{
                          width: s(CELL),
                          height: s(CELL),
                          marginLeft: c === 0 ? 0 : s(GAP),
                          borderRadius: s(18),
                          padding: s(14),
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: done
                            ? GOLD
                            : sq.is_free
                              ? 'rgba(201,168,76,0.13)'
                              : 'rgba(255,255,255,0.045)',
                          borderWidth: lined ? Math.max(1, s(3)) : Math.max(0.5, s(1.5)),
                          borderColor: lined
                            ? GOLD_LIGHT
                            : done || sq.is_free
                              ? 'rgba(201,168,76,0.6)'
                              : 'rgba(201,168,76,0.2)',
                        }}
                      >
                        {sq.is_free && (
                          <Text style={{ color: GOLD, fontFamily: MONO, fontWeight: '700', fontSize: s(16), letterSpacing: s(3), marginBottom: showGoals && !empty ? s(6) : 0 }}>
                            FREE
                          </Text>
                        )}
                        {showGoals && !empty ? (
                          <Text
                            numberOfLines={sq.is_free ? 4 : 6}
                            adjustsFontSizeToFit
                            minimumFontScale={0.55}
                            style={{
                              color: done ? INK : TEXT,
                              fontFamily: SERIF,
                              fontWeight: done ? '600' : '400',
                              fontSize: s(28),
                              textAlign: 'center',
                              marginTop: done ? s(12) : 0,
                            }}
                          >
                            {sq.body}
                          </Text>
                        ) : !showGoals && done ? (
                          <View style={{ width: s(60), height: s(60), borderRadius: s(30), backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }}>
                            <Ionicons name="checkmark" size={s(40)} color={GOLD} />
                          </View>
                        ) : !showGoals && !empty && !sq.is_free ? (
                          <View style={{ width: s(10), height: s(10), borderRadius: s(5), backgroundColor: 'rgba(201,168,76,0.45)' }} />
                        ) : null}
                        {showGoals && done && !empty && (
                          <View style={{ position: 'absolute', top: s(8), right: s(8), width: s(24), height: s(24), borderRadius: s(12), backgroundColor: INK, alignItems: 'center', justifyContent: 'center' }}>
                            <Ionicons name="checkmark" size={s(17)} color={GOLD} />
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}

              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: s(30) }}>
                <Text style={{ color: GOLD, fontFamily: MONO, fontWeight: '700', fontSize: s(24), letterSpacing: s(10) }}>
                  ARETE
                </Text>
                <Text style={{ color: MUTED, fontFamily: SERIF, fontStyle: 'italic', fontSize: s(30) }}>
                  Be who you want to be.
                </Text>
              </View>
            </View>
          </ViewShot>

          <View style={styles.segment}>
            {[
              { goals: true, label: 'SHOW GOALS' },
              { goals: false, label: 'SQUARES ONLY' },
            ].map(opt => (
              <TouchableOpacity
                key={opt.label}
                style={[styles.segmentBtn, showGoals === opt.goals && styles.segmentBtnOn]}
                onPress={() => setShowGoals(opt.goals)}
              >
                <Text style={[styles.segmentText, showGoals === opt.goals && styles.segmentTextOn]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.note}>
            {failed
              ? 'Sharing did not work just now. Try again.'
              : showGoals
                ? 'Your goals as written. Your name is not on it.'
                : 'Which squares are done, without the goals.'}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelButton} onPress={onClose} disabled={sharing}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.shareButton} onPress={share} disabled={sharing}>
              {sharing ? (
                <ActivityIndicator size="small" color={BG} />
              ) : (
                <>
                  <Ionicons name="share-outline" size={16} color={BG} />
                  <Text style={styles.shareText}>Share</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(201,168,76,0.35)',
    marginTop: 14,
    alignSelf: 'flex-start',
  },
  segmentBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  segmentBtnOn: { backgroundColor: GOLD },
  segmentText: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  segmentTextOn: { color: BG },
  note: { color: '#9aa0a6', fontSize: 12, marginTop: 8 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  cancelButton: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ffffff22',
  },
  cancelText: { color: '#aaa', fontSize: 14, fontWeight: '600' },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GOLD,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 22,
    minWidth: 96,
    justifyContent: 'center',
  },
  shareText: { color: BG, fontSize: 14, fontWeight: '700' },
});
