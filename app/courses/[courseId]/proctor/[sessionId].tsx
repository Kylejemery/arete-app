import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, Text, TextInput,
    TouchableOpacity, View,
} from 'react-native';
import { paywallRoute } from '@/lib/paywall';
import {
    AcademyError, assessProctor, cachedAcademyCourse, getAcademyProctor, loadProctorState, saveProctorState,
    sendProctorMessage, type AcademyProctor, type ObjectiveStatus, type ProctorMessage, type ProctorObjective,
    type ProctorState, isSeminarCourse,
} from '@/lib/academyNative';
import { BODY, CARD, GOLD, MUTED, Prose, WARM, academy as s } from '@/components/academy/AcademyUI';
import { goBack } from '@/lib/navigation';

const GREEN = '#5fbf7f';

const STATUS_LABEL: Record<ObjectiveStatus, string> = {
    demonstrated: 'Shown',
    partial: 'Partly shown',
    not_demonstrated: 'Not yet',
};
const STATUS_COLOR: Record<ObjectiveStatus, string> = { demonstrated: GREEN, partial: GOLD, not_demonstrated: '#555' };

/**
 * The Socratic Proctor, native. The Academy site holds the conversation: the
 * same thread, prompt, objectives and assessment as the course page on the
 * web, so a seminar can move between the two. The app keeps the few values
 * the web page keeps between turns (which objective to press next, how long
 * each has stalled, when the last assessment ran).
 */
export default function ProctorScreen() {
    const router = useRouter();
    const params = useLocalSearchParams<{ courseId: string; sessionId: string }>();
    const courseId = params.courseId;
    const sessionId = Number(params.sessionId);
    const courseCode = cachedAcademyCourse(courseId)?.code ?? null;

    const [data, setData] = useState<AcademyProctor | null>(null);
    const [messages, setMessages] = useState<ProctorMessage[]>([]);
    const [objectives, setObjectives] = useState<ProctorObjective[]>([]);
    const [error, setError] = useState<{ message: string; upgrade: boolean } | null>(null);
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const [assessing, setAssessing] = useState(false);
    const [assessError, setAssessError] = useState<string | null>(null);
    const [nudge, setNudge] = useState(false);
    const [showObjectives, setShowObjectives] = useState(false);
    const state = useRef<ProctorState | null>(null);
    const assessRunning = useRef(false);
    const scroll = useRef<ScrollView>(null);

    const setState = (next: ProctorState) => {
        state.current = next;
        saveProctorState(courseId, sessionId, next);
    };

    const load = useCallback(async () => {
        setError(null);
        try {
            const [p, saved] = await Promise.all([getAcademyProctor(courseId, sessionId), loadProctorState(courseId, sessionId)]);
            state.current = saved;
            setData(p);
            setMessages(p.messages);
            setObjectives(p.objectives);
        } catch (e) {
            if (e instanceof AcademyError) setError({ message: e.message, upgrade: e.upgrade });
            else setError({ message: 'The Academy could not be reached.', upgrade: false });
        }
    }, [courseId, sessionId]);

    useEffect(() => { load(); }, [load]);

    const toEnd = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);

    const assess = async (manual: boolean) => {
        if (assessRunning.current || !state.current) return;
        assessRunning.current = true;
        setAssessing(true);
        setAssessError(null);
        if (manual) setNudge(false);
        try {
            const r = await assessProctor(courseId, sessionId, state.current);
            setObjectives(r.objectives);
            setState(r.state);
            setShowObjectives(true);
            setNudge(false);
            scroll.current?.scrollTo({ y: 0, animated: true });
        } catch (e) {
            // An assessment the cadence started is quiet when it fails; the
            // next one will catch up. One the student asked for says why.
            if (manual) setAssessError(e instanceof Error ? e.message : 'The assessment could not run just now. Try again.');
        } finally {
            assessRunning.current = false;
            setAssessing(false);
        }
    };

    const send = async () => {
        const text = draft.trim();
        if (!text || sending || !state.current) return;
        setSending(true);
        setSendError(null);
        setMessages(prev => [...prev, { role: 'user', content: text }]);
        setDraft('');
        toEnd();
        try {
            const r = await sendProctorMessage(courseId, sessionId, text, state.current);
            setMessages(prev => [...prev, { role: 'assistant', content: r.reply }]);
            // The direct question has been asked; the next assessment picks again.
            setState({ ...state.current, targetId: null, lastTargetId: r.targetUsed ?? state.current.lastTargetId });
            if (r.assessNudge) setNudge(true);
            toEnd();
            if (r.assessDue) assess(false);
        } catch (e) {
            // Nothing was saved: take the message back into the box to send again.
            setMessages(prev => prev.slice(0, -1));
            setDraft(text);
            if (e instanceof AcademyError && e.upgrade) setError({ message: e.message, upgrade: true });
            else setSendError(e instanceof Error ? e.message : 'The Proctor could not answer just now. Send your message again.');
        } finally {
            setSending(false);
        }
    };

    const shown = objectives.filter(o => o.status === 'demonstrated').length;
    const started = messages.some(m => m.role === 'user');
    const unitWord = isSeminarCourse(courseId) ? 'Unit' : 'Session';

    return (
        <SafeAreaView style={s.screen}>
            <View style={s.header}>
                <TouchableOpacity onPress={() => goBack('/courses')} style={s.headerButton} hitSlop={8} accessibilityLabel="Back">
                    <Ionicons name="chevron-back" size={22} color={GOLD} />
                </TouchableOpacity>
                <Text style={s.headerTitle} numberOfLines={1}>
                    {courseCode ? `${courseCode} · ${unitWord} ${sessionId}` : `${unitWord} ${sessionId}`}
                </Text>
                <View style={s.headerButton} />
            </View>

            {error ? (
                <View style={s.center}>
                    <Text style={[s.noticeText, { textAlign: 'center' }]}>{error.message}</Text>
                    {error.upgrade ? (
                        <TouchableOpacity style={[s.primaryButton, { alignSelf: 'stretch' }]} onPress={() => router.push(paywallRoute('academy_upgrade'))}>
                            <Text style={s.primaryButtonText}>See Arete Premium</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity onPress={load} hitSlop={8}><Text style={s.link}>Try again</Text></TouchableOpacity>
                    )}
                </View>
            ) : !data ? (
                <View style={s.center}>
                    <ActivityIndicator size="large" color={GOLD} />
                    <Text style={s.waiting}>Opening the seminar…</Text>
                </View>
            ) : (
                <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    {objectives.length > 0 && (
                        <TouchableOpacity
                            style={{
                                flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                                paddingHorizontal: 18, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#2a2a3e',
                            }}
                            onPress={() => setShowObjectives(v => !v)}
                            accessibilityRole="button"
                            accessibilityLabel={showObjectives ? 'Hide the objectives' : 'Show the objectives'}
                        >
                            <Text style={s.kicker}>Objectives · {shown} of {objectives.length} shown</Text>
                            {assessing ? (
                                <Text style={s.meta}>Assessing…</Text>
                            ) : (
                                <Ionicons name={showObjectives ? 'chevron-up' : 'chevron-down'} size={18} color={GOLD} />
                            )}
                        </TouchableOpacity>
                    )}
                    {showObjectives && objectives.length > 0 && (
                        <ScrollView style={{ maxHeight: 300, borderBottomWidth: 1, borderBottomColor: '#2a2a3e' }} contentContainerStyle={{ padding: 18, gap: 12 }}>
                            {objectives.map(o => <Objective key={o.id} objective={o} />)}
                            <AssessButton assessing={assessing} nudge={nudge} disabled={!started} onPress={() => assess(true)} />
                            {assessError ? <Text style={[s.meta, { color: '#d9776b' }]}>{assessError}</Text> : null}
                            {!started ? (
                                <Text style={s.meta}>Answer the Proctor first, then ask to be assessed.</Text>
                            ) : null}
                        </ScrollView>
                    )}

                    <ScrollView
                        ref={scroll}
                        contentContainerStyle={[s.scroll, { gap: 12 }]}
                        keyboardShouldPersistTaps="handled"
                        onContentSizeChange={() => { if (!showObjectives) scroll.current?.scrollToEnd({ animated: false }); }}
                    >
                        <View style={[s.card, { marginBottom: 8 }]}>
                            <Text style={s.kicker}>{data.proctor.name}</Text>
                            <Text style={{ color: WARM, fontStyle: 'italic', fontSize: 14 }}>{data.proctor.tagline}</Text>
                            <Text style={[s.cardTitle, { marginTop: 6 }]}>{data.session.title}</Text>
                            {data.session.prompt ? <Prose text={data.session.prompt} style={{ fontSize: 15, lineHeight: 23 }} /> : null}
                        </View>

                        {!started && messages.length === 0 ? (
                            <Text style={[s.meta, { textAlign: 'center' }]}>
                                {data.session.prompt
                                    ? 'Begin with your answer to the question above. The Proctor will not lecture; it will question what you say.'
                                    : 'Read, then come and defend what you think the reading shows. The Proctor will not lecture; it will question what you say.'}
                            </Text>
                        ) : null}

                        {messages.map((m, i) => <Bubble key={i} message={m} />)}

                        {sending ? (
                            <View style={[bubble.base, bubble.proctor, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                                <ActivityIndicator size="small" color={GOLD} />
                                <Text style={s.waiting}>The Proctor is thinking…</Text>
                            </View>
                        ) : null}
                    </ScrollView>

                    {nudge && !showObjectives ? (
                        <View style={{ paddingHorizontal: 18, paddingTop: 10 }}>
                            <AssessButton assessing={assessing} nudge onPress={() => assess(true)} />
                            {assessError ? <Text style={[s.meta, { color: '#d9776b', marginTop: 6 }]}>{assessError}</Text> : null}
                        </View>
                    ) : null}

                    <View style={{ padding: 12, borderTopWidth: 1, borderTopColor: '#2a2a3e', gap: 6 }}>
                        {sendError ? <Text style={[s.meta, { color: '#d9776b' }]}>{sendError}</Text> : null}
                        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
                            <TextInput
                                value={draft}
                                onChangeText={(t: string) => setDraft(t)}
                                placeholder="Answer the Proctor"
                                placeholderTextColor={MUTED}
                                multiline
                                maxLength={8000}
                                editable={!sending}
                                style={{
                                    flex: 1, minHeight: 44, maxHeight: 140, backgroundColor: CARD, color: BODY,
                                    borderRadius: 12, borderWidth: 1, borderColor: '#c9a84c33',
                                    paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontSize: 16,
                                }}
                            />
                            <TouchableOpacity
                                onPress={send}
                                disabled={sending || !draft.trim()}
                                accessibilityRole="button"
                                accessibilityLabel="Send"
                                style={{
                                    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
                                    backgroundColor: sending || !draft.trim() ? '#c9a84c33' : GOLD,
                                }}
                            >
                                <Ionicons name="arrow-up" size={22} color={sending || !draft.trim() ? MUTED : '#1a1a2e'} />
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            )}
        </SafeAreaView>
    );
}

function Objective({ objective }: { objective: ProctorObjective }) {
    return (
        <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 6, backgroundColor: STATUS_COLOR[objective.status] }} />
            <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.body, { fontSize: 15, lineHeight: 22 }]}>{objective.description}</Text>
                <Text style={[s.meta, { color: STATUS_COLOR[objective.status] === '#555' ? MUTED : STATUS_COLOR[objective.status] }]}>
                    {STATUS_LABEL[objective.status]}
                </Text>
                {objective.note ? <Text style={[s.meta, { fontStyle: 'italic', lineHeight: 18 }]}>{objective.note}</Text> : null}
            </View>
        </View>
    );
}

function AssessButton({ assessing, nudge, disabled, onPress }: { assessing: boolean; nudge: boolean; disabled?: boolean; onPress: () => void }) {
    const off = assessing || disabled;
    return (
        <TouchableOpacity
            style={[nudge ? s.primaryButton : s.secondaryButton, off ? { opacity: 0.5 } : null]}
            onPress={onPress}
            disabled={off}
            accessibilityRole="button"
        >
            <Text style={nudge ? s.primaryButtonText : s.secondaryButtonText}>
                {assessing ? 'Assessing…' : 'Assess my understanding'}
            </Text>
        </TouchableOpacity>
    );
}

function Bubble({ message }: { message: ProctorMessage }) {
    const mine = message.role === 'user';
    return (
        <View style={[bubble.base, mine ? bubble.mine : bubble.proctor]}>
            {mine ? (
                <Text style={[s.body, { fontSize: 15, lineHeight: 22, color: '#fff' }]}>{message.content}</Text>
            ) : (
                <Prose text={message.content} style={{ fontSize: 15, lineHeight: 23 }} />
            )}
        </View>
    );
}

const bubble = {
    base: { maxWidth: '88%', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 } as const,
    mine: { alignSelf: 'flex-end', backgroundColor: '#c9a84c2e', borderWidth: 1, borderColor: '#c9a84c55' } as const,
    proctor: { alignSelf: 'flex-start', backgroundColor: CARD, borderWidth: 1, borderColor: '#c9a84c21' } as const,
};
