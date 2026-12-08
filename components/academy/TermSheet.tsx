import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { getAcademyLexicon, type LexiconTerm } from '@/lib/academyNative';

import { academy, BODY, CARD, GOLD, MUTED, WARM } from './AcademyUI';

// The definition of a Greek term, opened by a tap on a gold term in lesson
// text. The same entry the Academy page shows in its term popover: the Greek,
// how to say it, what it plainly means and what the Stoics meant by it. A
// related term opens in place.

export function TermSheet({ termId, shown, onClose }: { termId: string; shown: string; onClose: () => void }) {
  const [id, setId] = useState(termId);
  const [lexicon, setLexicon] = useState<Record<string, LexiconTerm> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getAcademyLexicon()
      .then(l => { if (live) setLexicon(l); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  const term = lexicon?.[id] ?? null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#000000aa' }} onPress={onClose} accessibilityLabel="Close the definition" />
      <View
        style={{
          backgroundColor: CARD,
          borderTopLeftRadius: 18,
          borderTopRightRadius: 18,
          borderTopWidth: 1,
          borderColor: '#c9a84c55',
          maxHeight: '75%',
        }}
      >
        <View style={[academy.row, { paddingHorizontal: 18, paddingTop: 14 }]}>
          <Text style={academy.kicker}>Lexicon</Text>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={academy.headerButton}>
            <Ionicons name="close" size={22} color={GOLD} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 6, paddingBottom: 40, gap: 12 }}>
          {term ? (
            <>
              <View style={{ gap: 2 }}>
                <Text style={{ color: GOLD, fontSize: 30, fontWeight: '600' }}>{term.greek}</Text>
                <Text style={{ color: WARM, fontSize: 17, fontStyle: 'italic' }}>{term.transliteration}</Text>
                <Text style={academy.meta}>
                  {term.pronunciation} · {term.partOfSpeech}
                </Text>
              </View>
              <View style={{ gap: 4 }}>
                <Text style={academy.sectionTitle}>Literally</Text>
                <Text style={academy.body}>{term.literalMeaning}</Text>
              </View>
              <View style={{ gap: 4 }}>
                <Text style={academy.sectionTitle}>For the Stoics</Text>
                <Text style={academy.body}>{term.stoicMeaning}</Text>
              </View>
              {term.translationNote ? (
                <View style={academy.notice}>
                  <Text style={academy.noticeText}>{term.translationNote}</Text>
                </View>
              ) : null}
              {term.relatedTerms.some(r => lexicon?.[r]) ? (
                <View style={{ gap: 8 }}>
                  <Text style={academy.sectionTitle}>Related</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {term.relatedTerms.filter(r => lexicon?.[r]).map(r => (
                      <TouchableOpacity
                        key={r}
                        style={academy.badge}
                        onPress={() => setId(r)}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${lexicon![r].transliteration}`}
                      >
                        <Text style={[academy.badgeText, { textTransform: 'none', fontSize: 13 }]}>
                          {lexicon![r].transliteration}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : null}
            </>
          ) : failed ? (
            <Text style={[academy.body, { color: BODY }]}>
              The definition of {shown} could not be loaded. Check your connection and tap the term again.
            </Text>
          ) : lexicon ? (
            <Text style={academy.body}>{shown} has no entry in the Lexicon yet.</Text>
          ) : (
            <View style={{ paddingVertical: 30, alignItems: 'center' }}>
              <ActivityIndicator color={GOLD} />
              <Text style={[academy.meta, { marginTop: 8, color: MUTED }]}>Opening the Lexicon</Text>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
