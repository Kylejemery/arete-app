import { useAgeStatus } from '../../hooks/useAgeStatus';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
    Alert,
    Animated,
    KeyboardAvoidingView,
    Modal,
    Platform,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSwipeNavigation } from '../../hooks/useSwipeNavigation';
import { useTierLimits } from '../../hooks/useTierLimits';
import { MAX_GOAL_LENGTH, defaultCardYear, getCard, saveSquare, squareLabel, writtenGoals, type CardSquare } from '@/lib/areteCard';
import { getJournalEntries, createJournalEntry, updateJournalEntry, deleteJournalEntry, getGoals, upsertGoal, updateGoal, completeGoal, deleteGoal, getReadingData } from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { API_BASE_URL } from '../../services/claudeService';
import type { Goal, Book } from '@/lib/types';
import { paywallRoute } from '@/lib/paywall';
import { firstSentence } from '@/lib/paywallCopy';
import SupportCard, { ImmediateSupportCard } from '../../components/SupportCard';
import { looksDistressed } from '@/lib/distress';

interface TodayDispatch {
    id: string;
    title: string;
    teaser: string;
    dispatch_date: string;
}

interface WeeklyInsight {
    id: string;
    insight_text: string;
    dominant_theme: string | null;
    analysis_week: string;
    // Free tier: the server sends the first paragraph only (activation 7.2).
    teaser?: boolean;
}

export interface UnifiedEntry {
    id: string;
    type: 'reflection' | 'quote' | 'belief' | 'idea';
    content: string;
    createdAt: number;
    updatedAt: number;
    bookTitle?: string;
    author?: string;
    source?: string;
    rawInput?: string;
    dialogueHistory?: { role: 'user' | 'cabinet'; content: string; timestamp: number }[];
    encodedBelief?: string;
    virtueConcern?: string | null;
    hasVirtueConcern?: boolean;
    beliefStage?: 1 | 2 | 3 | 'encoded';
    refinedStatement?: string;
    virtueCheck?: { passed: boolean; concern: string | null; virtue: string | null } | null;
    topic?: string;
}

type FilterType = 'all' | 'reflection' | 'quote' | 'idea';

const TYPE_LABELS: Record<string, string> = {
    reflection: '📝 Reflection',
    quote: '📖 Quote',
    idea: '🧠 Idea',
};

const GOAL_CATEGORIES = ['GENERAL', 'PHYSICAL', 'BEHAVIORAL', 'HEALTH', 'FINANCIAL', 'MENTAL', 'CAREER', 'RELATIONSHIPS'] as const;

const CATEGORY_COLORS: Record<string, string> = {
    GENERAL: '#c9a84c',
    PHYSICAL: '#4a6fa5',
    BEHAVIORAL: '#7b5ea7',
    HEALTH: '#4caf50',
    FINANCIAL: '#26a69a',
    MENTAL: '#9c27b0',
    CAREER: '#e87040',
    RELATIONSHIPS: '#e84077',
};

const STATUS_COLORS: Record<string, string> = {
    active: '#c9a84c',
    in_progress: '#4a6fa5',
    achieved: '#4caf50',
};

const STATUS_LABELS: Record<string, string> = {
    active: 'ACTIVE',
    in_progress: 'IN PROGRESS',
    achieved: 'ACHIEVED',
};

type GoalStatus = 'active' | 'in_progress' | 'achieved';

export default function JournalScreen() {
    const router = useRouter();
    const swipeHandlers = useSwipeNavigation('/journal');
    const { tier } = useTierLimits();

    // ── Tab ──────────────────────────────────────────────────────────────────
    const [activeTab, setActiveTab] = useState<'journal' | 'goals'>('journal');

    // ── Journal state ────────────────────────────────────────────────────────
    const [entries, setEntries] = useState<UnifiedEntry[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState<FilterType>('all');
    const [showTypeSelector, setShowTypeSelector] = useState(false);
    const [showInputForm, setShowInputForm] = useState(false);
    const [inputType, setInputType] = useState<'reflection' | 'quote' | 'idea' | null>(null);
    const [editingEntry, setEditingEntry] = useState<UnifiedEntry | null>(null);
    const [textInput, setTextInput] = useState('');
    const [quoteText, setQuoteText] = useState('');
    const [quoteSource, setQuoteSource] = useState('');
    const [quoteSourceMode, setQuoteSourceMode] = useState<'dropdown' | 'custom'>('dropdown');
    const [bookOptions, setBookOptions] = useState<Book[]>([]);
    const [showSourcePicker, setShowSourcePicker] = useState(false);
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
    const [longPressEntry, setLongPressEntry] = useState<UnifiedEntry | null>(null);

    // ── Daily Dispatch card ──────────────────────────────────────────────────
    const [todayDispatch, setTodayDispatch] = useState<TodayDispatch | null>(null);
    const [dispatchDismissed, setDispatchDismissed] = useState(false);

    // ── Weekly Insight card ──────────────────────────────────────────────────
    const [weeklyInsight, setWeeklyInsight] = useState<WeeklyInsight | null>(null);
    const [insightDismissed, setInsightDismissed] = useState(false);
    const [insightExpanded, setInsightExpanded] = useState(false);
    const { isTeen } = useAgeStatus();
    // Run B, Part B5: the support card at once after a teen's entry that
    // reads as distress. Checked on the device; nothing is sent or logged.
    const [showImmediateSupport, setShowImmediateSupport] = useState(false);

    // ── Goals state ──────────────────────────────────────────────────────────
    const [goals, setGoals] = useState<Goal[]>([]);
    const [goalsLoading, setGoalsLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [showCompleted, setShowCompleted] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newDescription, setNewDescription] = useState('');
    const [newTargetDate, setNewTargetDate] = useState('');
    const [newCategory, setNewCategory] = useState<string>('GENERAL');
    const [saving, setSaving] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const toastOpacity = useRef(new Animated.Value(0)).current;
    const [goalStatuses, setGoalStatuses] = useState<Record<string, GoalStatus>>({});
    // The goal open in the Add Goal sheet, when it is being edited rather than added.
    const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
    // Goals written on this year's Arete card, listed beside the goals above.
    // Edits here save to the card's square, so the card and the list agree.
    const [cardSquares, setCardSquares] = useState<CardSquare[]>([]);
    const [cardEdit, setCardEdit] = useState<{ square: CardSquare; body: string } | null>(null);

    useFocusEffect(
        useCallback(() => {
            loadEntries();
            loadGoals();
            loadBooks();
            loadDispatch();
            loadInsight();
        }, [])
    );

    // ── Daily Dispatch ────────────────────────────────────────────────────────
    // Dismissal is keyed by date so the card returns each morning with a new
    // dispatch (the AsyncStorage flag is effectively cleared at midnight).
    const loadDispatch = async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) return;
            const res = await fetch(`${API_BASE_URL}/api/dispatch/today`, {
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const data = await res.json().catch(() => ({}));
            const d: TodayDispatch | null = data?.dispatch || null;
            if (!d) { setTodayDispatch(null); return; }
            setTodayDispatch(d);
            const dismissedDate = await AsyncStorage.getItem('dispatch_dismissed_date');
            setDispatchDismissed(dismissedDate === d.dispatch_date);
        } catch (e) { console.error('loadDispatch error:', e); }
    };

    const dismissDispatch = async () => {
        if (todayDispatch) {
            await AsyncStorage.setItem('dispatch_dismissed_date', todayDispatch.dispatch_date);
        }
        setDispatchDismissed(true);
    };

    // ── Weekly Insight ────────────────────────────────────────────────────────
    // Fetched only when the journal tab is focused — the server marks the
    // insight delivered on first fetch, so it must not be loaded in the
    // background. Dismissal is keyed by analysis_week so next week's insight
    // brings the card back.
    const loadInsight = async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) return;
            const res = await fetch(`${API_BASE_URL}/api/user/insight`, {
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const data = await res.json().catch(() => ({}));
            const insight: WeeklyInsight | null = data?.insight || null;
            if (!insight?.insight_text) { setWeeklyInsight(null); return; }
            setWeeklyInsight(insight);
            const dismissedWeek = await AsyncStorage.getItem('insight_dismissed_week');
            setInsightDismissed(dismissedWeek === insight.analysis_week);
        } catch (e) { console.error('loadInsight error:', e); }
    };

    const dismissInsight = async () => {
        if (weeklyInsight) {
            await AsyncStorage.setItem('insight_dismissed_week', weeklyInsight.analysis_week);
        }
        setInsightDismissed(true);
    };

    // ── Journal functions ────────────────────────────────────────────────────
    const loadEntries = async () => {
        try {
            const dbEntries = await getJournalEntries();
            const mapped: UnifiedEntry[] = dbEntries
                .filter(e => e.type !== 'belief')
                .map(e => ({
                    id: e.id,
                    type: e.type,
                    content: e.content,
                    createdAt: new Date(e.created_at).getTime(),
                    updatedAt: new Date(e.updated_at).getTime(),
                    bookTitle: e.book_title,
                    author: e.author,
                    source: e.source,
                    rawInput: e.raw_input,
                    dialogueHistory: e.dialogue_history as any,
                    encodedBelief: e.encoded_belief,
                    virtueConcern: e.virtue_check?.concern ?? null,
                    hasVirtueConcern: e.virtue_check ? !e.virtue_check.passed : false,
                    beliefStage: e.belief_stage as any,
                    refinedStatement: e.refined_statement,
                    virtueCheck: e.virtue_check as any,
                    topic: e.topic,
                }));
            setEntries(mapped);
        } catch (e) { console.error(e); }
    };

    const loadBooks = async () => {
        try {
            const data = await getReadingData();
            if (data) {
                setBookOptions([...(data.current_books || []), ...(data.books_read || [])]);
            }
        } catch (e) { console.error(e); }
    };

    const filteredEntries = entries
        .filter(e => activeFilter === 'all' || e.type === activeFilter)
        .filter(e => {
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            const text = [e.content, e.bookTitle, e.author, e.source, e.topic, e.rawInput]
                .filter(Boolean).join(' ').toLowerCase();
            return text.includes(q);
        })
        .sort((a, b) => b.createdAt - a.createdAt);

    const addEntry = async () => {
        if (inputType === 'quote') {
            if (!quoteText.trim()) {
                Alert.alert('Required', 'Please enter a quote.');
                return;
            }
            const created = await createJournalEntry({
                type: 'quote',
                content: quoteText.trim(),
                source: quoteSource.trim() || undefined,
            });
            if (created) {
                const entry: UnifiedEntry = {
                    id: created.id,
                    type: 'quote',
                    content: created.content,
                    source: created.source,
                    createdAt: new Date(created.created_at).getTime(),
                    updatedAt: new Date(created.updated_at).getTime(),
                };
                setEntries([entry, ...entries]);
            }
            resetInputForm();
            return;
        }
        if (!textInput.trim()) return;
        if (isTeen && looksDistressed(textInput)) setShowImmediateSupport(true);
        const created = await createJournalEntry({
            type: inputType!,
            content: textInput.trim(),
        });
        if (created) {
            const entry: UnifiedEntry = {
                id: created.id,
                type: created.type,
                content: created.content,
                createdAt: new Date(created.created_at).getTime(),
                updatedAt: new Date(created.updated_at).getTime(),
            };
            setEntries([entry, ...entries]);
        }
        resetInputForm();
    };

    const updateEntry = async () => {
        if (!editingEntry) return;
        if (editingEntry.type === 'quote') {
            if (!quoteText.trim()) {
                Alert.alert('Required', 'Please enter a quote.');
                return;
            }
            await updateJournalEntry(editingEntry.id, {
                content: quoteText.trim(),
                source: quoteSource.trim() || undefined,
            });
            const updated: UnifiedEntry = {
                ...editingEntry,
                content: quoteText.trim(),
                source: quoteSource.trim() || undefined,
                updatedAt: Date.now(),
            };
            setEntries(entries.map(e => e.id === updated.id ? updated : e));
        } else {
            if (!textInput.trim()) return;
            await updateJournalEntry(editingEntry.id, { content: textInput.trim() });
            const updated: UnifiedEntry = { ...editingEntry, content: textInput.trim(), updatedAt: Date.now() };
            setEntries(entries.map(e => e.id === updated.id ? updated : e));
        }
        resetInputForm();
    };

    const deleteEntry = (id: string) => {
        Alert.alert('Delete this entry?', 'This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    await deleteJournalEntry(id);
                    setEntries(entries.filter(e => e.id !== id));
                    setLongPressEntry(null);
                }
            },
        ]);
    };

    const resetInputForm = () => {
        setShowInputForm(false);
        setEditingEntry(null);
        setTextInput('');
        setQuoteText(''); setQuoteSource(''); setQuoteSourceMode('dropdown');
        setInputType(null);
    };

    const openEdit = (entry: UnifiedEntry) => {
        setLongPressEntry(null);
        setEditingEntry(entry);
        if (entry.type === 'quote') {
            setQuoteText(entry.content);
            const src = entry.source || '';
            const isCustom = !!src && !bookOptions.some(b => `${b.title} — ${b.author}` === src);
            setQuoteSource(src);
            setQuoteSourceMode(isCustom ? 'custom' : 'dropdown');
        } else {
            setTextInput(entry.content);
        }
        setInputType(entry.type as 'reflection' | 'quote' | 'idea');
        setShowInputForm(true);
    };

    const selectType = (type: 'reflection' | 'quote' | 'idea') => {
        setShowTypeSelector(false);
        setInputType(type);
        setEditingEntry(null);
        setTextInput(''); setQuoteText(''); setQuoteSource(''); setQuoteSourceMode('dropdown');
        setShowInputForm(true);
    };

    const formatDate = (ts: number) =>
        new Date(ts).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

    const toggleExpand = (id: string) => {
        setExpandedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    };

    // ── Goals functions ──────────────────────────────────────────────────────

    const normalizeTargetDate = (raw: string): string | undefined => {
        const s = raw.trim();
        if (!s) return undefined;
        if (/^\d{4}$/.test(s)) return `${s}-01-01`;
        if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
        return s;
    };

    const loadGoals = async () => {
        setGoalsLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setUserId(user.id);
            const [data, card] = await Promise.all([
                getGoals(user.id),
                getCard(user.id, defaultCardYear()).catch(e => {
                    console.error('load card goals error:', e);
                    return [] as CardSquare[];
                }),
            ]);
            setGoals(data);
            setCardSquares(card);
        } catch (e) {
            console.error('loadGoals error:', e);
        } finally {
            setGoalsLoading(false);
        }
    };

    const showToast = (message: string) => {
        setToastMessage(message);
        Animated.sequence([
            Animated.timing(toastOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
            Animated.delay(2000),
            Animated.timing(toastOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
        ]).start(() => setToastMessage(null));
    };

    const handleComplete = (goal: Goal) => {
        Alert.alert(
            'Mark this goal as complete?',
            `"${goal.title}"`,
            [
                { text: 'No', style: 'cancel' },
                {
                    text: 'Yes', onPress: async () => {
                        try {
                            const updated = await completeGoal(goal.id);
                            setGoals(prev => prev.map(g => g.id === goal.id ? updated : g));
                            showToast('Goal achieved. 🏛️');
                        } catch (e) {
                            console.error('completeGoal error:', e);
                        }
                    },
                },
            ]
        );
    };

    const cycleStatus = (goal: Goal) => {
        const current = goalStatuses[goal.id] || 'active';
        if (current === 'active') {
            setGoalStatuses(prev => ({ ...prev, [goal.id]: 'in_progress' }));
        } else if (current === 'in_progress') {
            handleComplete(goal);
        }
    };

    const handleAdd = async () => {
        if (!newTitle.trim() || !userId) return;
        setSaving(true);
        try {
            if (editingGoal) {
                const updated = await updateGoal(editingGoal.id, {
                    title: newTitle.trim(),
                    description: newDescription.trim() || null,
                    target_date: normalizeTargetDate(newTargetDate) ?? null,
                    category: newCategory,
                });
                setGoals(prev => prev.map(g => g.id === updated.id ? updated : g));
                closeModal();
                return;
            }
            const created = await upsertGoal({
                user_id: userId,
                title: newTitle.trim(),
                description: newDescription.trim() || undefined,
                target_date: normalizeTargetDate(newTargetDate),
                category: newCategory,
                source: 'user',
                completed: false,
            });
            setGoals(prev => [...prev, created]);
            setShowAddModal(false);
            setNewTitle('');
            setNewDescription('');
            setNewTargetDate('');
            setNewCategory('GENERAL');
        } catch (e) {
            console.error('upsertGoal error:', e);
            Alert.alert('Could not save', 'That goal did not save. Try again.');
        } finally {
            setSaving(false);
        }
    };

    const openEditGoal = (goal: Goal) => {
        setEditingGoal(goal);
        setNewTitle(goal.title);
        setNewDescription(goal.description ?? '');
        setNewTargetDate(goal.target_date ?? '');
        setNewCategory((goal.category || 'GENERAL').toUpperCase());
        setShowAddModal(true);
    };

    const reopenGoal = async (goal: Goal) => {
        try {
            const updated = await updateGoal(goal.id, { completed: false, completed_at: null });
            setGoals(prev => prev.map(g => g.id === updated.id ? updated : g));
            setGoalStatuses(prev => ({ ...prev, [goal.id]: 'active' }));
            closeModal();
        } catch (e) {
            console.error('reopenGoal error:', e);
            Alert.alert('Could not save', 'That goal did not save. Try again.');
        }
    };

    const confirmDeleteGoal = (goal: Goal) => {
        Alert.alert('Delete this goal?', `"${goal.title}" will be gone for good.`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    try {
                        await deleteGoal(goal.id);
                        setGoals(prev => prev.filter(g => g.id !== goal.id));
                        closeModal();
                    } catch (e) {
                        console.error('deleteGoal error:', e);
                        Alert.alert('Could not delete', 'Try again.');
                    }
                },
            },
        ]);
    };

    // ── Goals on the Arete card ──────────────────────────────────────────────
    const saveCardSquare = async (next: CardSquare) => {
        if (!userId) return;
        const prev = cardSquares;
        setCardSquares(sq => sq.map(s => s.position === next.position ? next : s));
        try {
            await saveSquare(userId, defaultCardYear(), next);
        } catch (e) {
            console.error('saveSquare error:', e);
            setCardSquares(prev);
            Alert.alert('Could not save', 'That change to your card did not save. Try again.');
        }
    };

    const saveCardEdit = async (done?: boolean) => {
        if (!cardEdit) return;
        const body = cardEdit.body.trim();
        if (!body) return;
        let completed_at = cardEdit.square.completed_at;
        if (done === true) completed_at = completed_at ?? new Date().toISOString();
        if (done === false) completed_at = null;
        const square = cardEdit.square;
        setCardEdit(null);
        await saveCardSquare({ ...square, body, completed_at });
        if (done === true) showToast('Goal achieved. 🏛️');
    };

    const clearCardGoal = (square: CardSquare) => {
        Alert.alert(
            'Take this goal off your card?',
            `Square ${squareLabel(square.position)} will be blank again.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Take off', style: 'destructive', onPress: async () => {
                        setCardEdit(null);
                        await saveCardSquare({ ...square, body: '', completed_at: null });
                    },
                },
            ],
        );
    };

    const closeModal = () => {
        setShowAddModal(false);
        setEditingGoal(null);
        setNewTitle('');
        setNewDescription('');
        setNewTargetDate('');
        setNewCategory('GENERAL');
    };

    const formatTargetDate = (dateStr: string) => {
        try {
            return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
                month: 'long', day: 'numeric', year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    const formatCompletedDate = (dateStr: string) => {
        try {
            return new Date(dateStr).toLocaleDateString('en-US', {
                month: 'short', day: 'numeric', year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    const activeGoals = goals.filter(g => !g.completed);
    const completedGoals = goals.filter(g => g.completed);
    const cardGoals = writtenGoals(cardSquares);
    const activeCardGoals = cardGoals.filter(s => !s.completed_at);
    const completedCardGoals = cardGoals.filter(s => !!s.completed_at);
    const cardYear = defaultCardYear();

    // ── Sub-screen: Input Form ───────────────────────────────────────────────
    if (showInputForm && inputType) {
        const isEditing = !!editingEntry;
        return (
            <SafeAreaView style={styles.container}>
                <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    <View style={styles.formHeader}>
                        <TouchableOpacity onPress={resetInputForm} style={styles.backButton}>
                            <Ionicons name="arrow-back" size={22} color="#c9a84c" />
                        </TouchableOpacity>
                        <Text style={styles.formTitle}>
                            {isEditing ? 'Edit' : 'New'} {TYPE_LABELS[inputType]}
                        </Text>
                        <TouchableOpacity style={styles.saveButtonHeader} onPress={isEditing ? updateEntry : addEntry}>
                            <Text style={styles.saveButtonHeaderText}>Save</Text>
                        </TouchableOpacity>
                    </View>
                    <ScrollView
                        style={styles.scrollView}
                        contentContainerStyle={styles.formContent}
                        keyboardShouldPersistTaps="handled"
                    >
                        {inputType === 'quote' ? (
                            <>
                                <TextInput
                                    style={styles.largeInput}
                                    placeholder='"Enter quote..."'
                                    placeholderTextColor="#555"
                                    multiline
                                    autoFocus
                                    value={quoteText}
                                    onChangeText={setQuoteText}
                                    textAlignVertical="top"
                                />
                                <Text style={styles.sourceLabel}>Source</Text>
                                {quoteSourceMode === 'custom' ? (
                                    <View>
                                        <TextInput
                                            style={styles.smallInput}
                                            placeholder="Article, podcast, person..."
                                            placeholderTextColor="#555"
                                            value={quoteSource}
                                            onChangeText={setQuoteSource}
                                        />
                                        <TouchableOpacity
                                            style={styles.backToListLink}
                                            onPress={() => { setQuoteSourceMode('dropdown'); setQuoteSource(''); }}
                                        >
                                            <Text style={styles.backToListText}>← Back to list</Text>
                                        </TouchableOpacity>
                                    </View>
                                ) : (
                                    <TouchableOpacity
                                        style={styles.sourceButton}
                                        onPress={() => setShowSourcePicker(true)}
                                    >
                                        <Text style={quoteSource ? styles.sourceButtonValueText : styles.sourceButtonPlaceholderText} numberOfLines={1}>
                                            {quoteSource || 'Select or enter source (optional)'}
                                        </Text>
                                        <Ionicons name="chevron-down" size={16} color="#888" />
                                    </TouchableOpacity>
                                )}
                            </>
                        ) : (
                            <TextInput
                                style={styles.largeInput}
                                placeholder={inputType === 'reflection' ? "What's on your mind?" : "What seed do you want to keep?"}
                                placeholderTextColor="#555"
                                multiline
                                autoFocus
                                value={textInput}
                                onChangeText={setTextInput}
                                textAlignVertical="top"
                            />
                        )}
                    </ScrollView>
                </KeyboardAvoidingView>

                {/* Source picker modal */}
                <Modal
                    visible={showSourcePicker}
                    transparent
                    animationType="slide"
                    onRequestClose={() => setShowSourcePicker(false)}
                >
                    <TouchableWithoutFeedback onPress={() => setShowSourcePicker(false)}>
                        <View style={styles.modalOverlay}>
                            <TouchableWithoutFeedback>
                                <View style={styles.sourcePickerSheet}>
                                    <Text style={styles.typeSelectorTitle}>Select Source</Text>
                                    <ScrollView showsVerticalScrollIndicator={false}>
                                        <TouchableOpacity
                                            style={styles.sourcePickerOption}
                                            onPress={() => { setQuoteSource(''); setShowSourcePicker(false); }}
                                        >
                                            <Text style={styles.sourcePickerOptionText}>None</Text>
                                        </TouchableOpacity>
                                        {bookOptions.map((book, i) => (
                                            <TouchableOpacity
                                                key={i}
                                                style={[
                                                    styles.sourcePickerOption,
                                                    quoteSource === `${book.title} — ${book.author}` && styles.sourcePickerOptionActive,
                                                ]}
                                                onPress={() => {
                                                    setQuoteSource(`${book.title} — ${book.author}`);
                                                    setQuoteSourceMode('dropdown');
                                                    setShowSourcePicker(false);
                                                }}
                                            >
                                                <Text style={styles.sourcePickerBookTitle}>{book.title}</Text>
                                                <Text style={styles.sourcePickerBookAuthor}>{book.author}</Text>
                                            </TouchableOpacity>
                                        ))}
                                        <TouchableOpacity
                                            style={[styles.sourcePickerOption, styles.sourcePickerCustomOption]}
                                            onPress={() => {
                                                setQuoteSourceMode('custom');
                                                setQuoteSource('');
                                                setShowSourcePicker(false);
                                            }}
                                        >
                                            <Text style={styles.sourcePickerCustomText}>Enter custom source...</Text>
                                        </TouchableOpacity>
                                    </ScrollView>
                                    <TouchableOpacity style={styles.cancelButton} onPress={() => setShowSourcePicker(false)}>
                                        <Text style={styles.cancelText}>Cancel</Text>
                                    </TouchableOpacity>
                                </View>
                            </TouchableWithoutFeedback>
                        </View>
                    </TouchableWithoutFeedback>
                </Modal>
            </SafeAreaView>
        );
    }

    // ── Main Render ──────────────────────────────────────────────────────────
    return (
        <SafeAreaView style={styles.container} {...swipeHandlers}>
            {/* Header */}
            <View style={styles.header}>
                {/* Tab switcher */}
                <View style={styles.tabRow}>
                    <TouchableOpacity
                        style={[styles.tabButton, activeTab === 'journal' && styles.tabButtonActive]}
                        onPress={() => setActiveTab('journal')}
                    >
                        <Text style={[styles.tabButtonText, activeTab === 'journal' && styles.tabButtonTextActive]}>
                            📓 Journal
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tabButton, activeTab === 'goals' && styles.tabButtonActive]}
                        onPress={() => setActiveTab('goals')}
                    >
                        <Text style={[styles.tabButtonText, activeTab === 'goals' && styles.tabButtonTextActive]}>
                            Goals
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Journal-specific: search + filters */}
                {activeTab === 'journal' && (
                    <>
                        <View style={styles.searchContainer}>
                            <Ionicons name="search-outline" size={16} color="#888" />
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Search entries..."
                                placeholderTextColor="#555"
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                            />
                            {searchQuery.length > 0 && (
                                <TouchableOpacity onPress={() => setSearchQuery('')}>
                                    <Ionicons name="close-circle" size={16} color="#888" />
                                </TouchableOpacity>
                            )}
                        </View>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.filterBar}
                            contentContainerStyle={styles.filterBarContent}
                        >
                            {(['all', 'reflection', 'quote', 'idea'] as FilterType[]).map(f => (
                                <TouchableOpacity
                                    key={f}
                                    style={[styles.filterChip, activeFilter === f && styles.filterChipActive]}
                                    onPress={() => setActiveFilter(prev => prev === f ? 'all' : f)}
                                >
                                    <Text style={[styles.filterChipText, activeFilter === f && styles.filterChipTextActive]}>
                                        {f === 'all' ? 'All'
                                            : f === 'reflection' ? '📝 Reflection'
                                            : f === 'quote' ? '📖 Quote'
                                            : '🧠 Idea'}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </>
                )}

                {/* Goals-specific: Add Goal button */}
                {activeTab === 'goals' && (
                    <View style={styles.goalsSubHeader}>
                        <TouchableOpacity style={styles.addButton} onPress={() => setShowAddModal(true)}>
                            <Ionicons name="add" size={18} color="#1a1a2e" />
                            <Text style={styles.addButtonText}>Add Goal</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* Journal feed */}
            {activeTab === 'journal' && (
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={styles.feedContent}
                    showsVerticalScrollIndicator={false}
                >
                    {showImmediateSupport && <ImmediateSupportCard onDismiss={() => setShowImmediateSupport(false)} />}
                    <SupportCard />
                    {todayDispatch && !dispatchDismissed && (
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={styles.dispatchCard}
                            onPress={() => router.push({ pathname: '/dispatch', params: { dispatch_id: todayDispatch.id } } as any)}
                        >
                            <View style={styles.dispatchHeaderRow}>
                                <Text style={styles.dispatchEyebrow}>
                                    ☀️ Daily Dispatch · {new Date(todayDispatch.dispatch_date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' })}
                                </Text>
                                <TouchableOpacity onPress={dismissDispatch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                    <Ionicons name="close" size={16} color="#888" />
                                </TouchableOpacity>
                            </View>
                            <Text style={styles.dispatchTitle}>{todayDispatch.title}</Text>
                            <Text style={styles.dispatchTeaser} numberOfLines={2}>{todayDispatch.teaser}</Text>
                            <Text style={styles.dispatchReadMore}>Read more →</Text>
                        </TouchableOpacity>
                    )}
                    {weeklyInsight && !insightDismissed && (
                        <TouchableOpacity
                            activeOpacity={0.85}
                            style={styles.insightCard}
                            onPress={() => {
                                // Free tier sees the 3-line preview; the full
                                // insight is the premium moment.
                                if (isTeen) {
                                    setInsightExpanded(prev => !prev);
                                } else if (tier === 'free' || weeklyInsight.teaser) {
                                    router.push(paywallRoute('insight_tease'));
                                } else {
                                    setInsightExpanded(prev => !prev);
                                }
                            }}
                        >
                            <View style={styles.dispatchHeaderRow}>
                                <Text style={styles.dispatchEyebrow}>
                                    🦉 Weekly Insight · Week of {new Date(weeklyInsight.analysis_week + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
                                </Text>
                                <TouchableOpacity onPress={dismissInsight} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                    <Ionicons name="close" size={16} color="#888" />
                                </TouchableOpacity>
                            </View>
                            {!isTeen && (tier === 'free' || weeklyInsight.teaser) ? (
                                // The free tier tease (audit section 5.3, retention plan
                                // R11): what they noticed, the first sentence of it, and
                                // what Premium adds.
                                <>
                                    <Text style={styles.insightTheme}>Your counselors noticed something in your week.</Text>
                                    <Text style={styles.insightText}>{firstSentence(weeklyInsight.insight_text)}</Text>
                                    <Text style={styles.insightTeaseNote}>
                                        Premium shows the full pattern: what they saw, where it shows up in your check ins, and one thing to try. Free for 7 days.
                                    </Text>
                                    <Text style={styles.dispatchReadMore}>Unlock the full insight →</Text>
                                </>
                            ) : (
                                <>
                                    {weeklyInsight.dominant_theme ? (
                                        <Text style={styles.insightTheme}>{weeklyInsight.dominant_theme}</Text>
                                    ) : null}
                                    <Text
                                        style={styles.insightText}
                                        numberOfLines={insightExpanded ? undefined : 3}
                                    >
                                        {weeklyInsight.insight_text}
                                    </Text>
                                    <Text style={styles.dispatchReadMore}>
                                        {insightExpanded ? 'Show less' : 'Read insight →'}
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    )}
                    {filteredEntries.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <Ionicons name="book-outline" size={52} color="#c9a84c22" />
                            <Text style={styles.emptyText}>No entries yet.</Text>
                            <Text style={styles.emptySubtext}>Tap + to add your first entry.</Text>
                        </View>
                    ) : filteredEntries.map(entry => {
                        const isExpanded = expandedIds.has(entry.id);
                        const displayText = entry.content;
                        const preview = displayText && displayText.length > 120
                            ? displayText.slice(0, 120) + '...'
                            : displayText;

                        return (
                            <TouchableOpacity
                                key={entry.id}
                                activeOpacity={0.85}
                                onPress={() => toggleExpand(entry.id)}
                                onLongPress={() => setLongPressEntry(entry)}
                                delayLongPress={500}
                            >
                                <View style={styles.entryCard}>
                                    <View style={styles.entryMeta}>
                                        <Text style={styles.typeBadge}>{TYPE_LABELS[entry.type]}</Text>
                                        <Text style={styles.entryDate}>{formatDate(entry.createdAt)}</Text>
                                    </View>
                                    {entry.type === 'quote' ? (
                                        <>
                                            <Text style={[styles.entryContent, isExpanded ? styles.entryContentFull : styles.entryContentPreview]}>
                                                &quot;{entry.content}&quot;
                                            </Text>
                                            {isExpanded ? (
                                                <View style={styles.quoteFooterRow}>
                                                    {entry.source ? (
                                                        <Text style={styles.quoteAuthor}>— {entry.source}</Text>
                                                    ) : (
                                                        <>
                                                            {entry.bookTitle && <Text style={styles.quoteBook}>📖 {entry.bookTitle}</Text>}
                                                            {entry.author && <Text style={styles.quoteAuthor}>— {entry.author}</Text>}
                                                        </>
                                                    )}
                                                </View>
                                            ) : (
                                                (entry.source || entry.bookTitle) ? (
                                                    <Text style={styles.quoteBookPreview}>
                                                        {entry.source ? `— ${entry.source}` : `📖 ${entry.bookTitle}`}
                                                    </Text>
                                                ) : null
                                            )}
                                        </>
                                    ) : (
                                        <>
                                            {entry.source === 'evening_reflection' && entry.rawInput && (
                                                <Text style={styles.entryPrompt}>{entry.rawInput}</Text>
                                            )}
                                            <Text style={[styles.entryContent, isExpanded ? styles.entryContentFull : styles.entryContentPreview]}>
                                                {isExpanded ? displayText : preview}
                                            </Text>
                                        </>
                                    )}
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            )}

            {/* Goals feed */}
            {activeTab === 'goals' && (
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={styles.goalsContent}
                    showsVerticalScrollIndicator={false}
                >
                    <TouchableOpacity
                        style={styles.areteCardEntry}
                        activeOpacity={0.85}
                        onPress={() => router.push('/arete-card' as any)}
                        accessibilityLabel={`Open your ${defaultCardYear()} Arete card`}
                    >
                        <View style={styles.areteCardLetters}>
                            <Text style={styles.areteCardLettersText}>ARETE</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.areteCardTitle}>{defaultCardYear()} Arete card</Text>
                            <Text style={styles.areteCardSub}>25 goals for the year. Five in a line is an Arete.</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color="#c9a84c" />
                    </TouchableOpacity>

                    {!goalsLoading && goals.length === 0 && cardGoals.length === 0 && (
                        <View style={styles.emptyContainer}>
                            <Ionicons name="flag-outline" size={52} color="#c9a84c22" />
                            <Text style={styles.emptyText}>No goals yet.</Text>
                            <Text style={styles.emptySubtext}>
                                Your goals from onboarding and your Arete card appear here. You can also add your own.
                            </Text>
                        </View>
                    )}

                    {activeGoals.length + activeCardGoals.length > 0 && (
                        <>
                            <Text style={styles.sectionLabel}>Active</Text>
                            {activeGoals.map(goal => {
                                const category = (goal.category?.toUpperCase() || 'GENERAL');
                                const accentColor = CATEGORY_COLORS[category] || CATEGORY_COLORS.GENERAL;
                                const status = goalStatuses[goal.id] || 'active';
                                const statusColor = STATUS_COLORS[status];
                                return (
                                    <View
                                        key={goal.id}
                                        style={[styles.goalCard, { borderLeftColor: accentColor, borderLeftWidth: 3 }]}
                                    >
                                        <TouchableOpacity
                                            style={styles.goalCardBody}
                                            activeOpacity={0.7}
                                            onPress={() => openEditGoal(goal)}
                                            accessibilityLabel={`Edit goal: ${goal.title}`}
                                        >
                                            <Text style={[styles.goalCategoryLabel, { color: accentColor }]}>
                                                {category}
                                            </Text>
                                            <Text style={styles.goalTitle}>{goal.title}</Text>
                                            {goal.description ? (
                                                <Text style={styles.goalDescription}>{goal.description}</Text>
                                            ) : null}
                                            {goal.target_date ? (
                                                <Text style={styles.goalDate}>By {formatTargetDate(goal.target_date)}</Text>
                                            ) : null}
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[
                                                styles.statusPill,
                                                { backgroundColor: statusColor + '22', borderColor: statusColor + '88' },
                                            ]}
                                            onPress={() => cycleStatus(goal)}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Text style={[styles.statusPillText, { color: statusColor }]}>
                                                {STATUS_LABELS[status]}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                );
                            })}
                            {activeCardGoals.map(square => (
                                <View
                                    key={`card-${square.position}`}
                                    style={[styles.goalCard, { borderLeftColor: '#c9a84c', borderLeftWidth: 3 }]}
                                >
                                    <TouchableOpacity
                                        style={styles.goalCardBody}
                                        activeOpacity={0.7}
                                        onPress={() => setCardEdit({ square, body: square.body })}
                                        accessibilityLabel={`Edit card goal: ${square.body}`}
                                    >
                                        <Text style={[styles.goalCategoryLabel, { color: '#c9a84c' }]}>
                                            {cardYear} card · {squareLabel(square.position)}
                                        </Text>
                                        <Text style={styles.goalTitle}>{square.body}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.statusPill, { backgroundColor: '#c9a84c22', borderColor: '#c9a84c88' }]}
                                        onPress={() => setCardEdit({ square, body: square.body })}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    >
                                        <Text style={[styles.statusPillText, { color: '#c9a84c' }]}>ON CARD</Text>
                                    </TouchableOpacity>
                                </View>
                            ))}
                        </>
                    )}

                    {completedGoals.length + completedCardGoals.length > 0 && (
                        <>
                            <TouchableOpacity
                                style={styles.completedToggle}
                                onPress={() => setShowCompleted(prev => !prev)}
                            >
                                <Text style={styles.completedToggleText}>
                                    {showCompleted ? 'Hide completed' : `Show completed (${completedGoals.length + completedCardGoals.length})`}
                                </Text>
                                <Ionicons
                                    name={showCompleted ? 'chevron-up' : 'chevron-down'}
                                    size={16}
                                    color="#888"
                                />
                            </TouchableOpacity>

                            {showCompleted && completedGoals.map(goal => {
                                const category = (goal.category?.toUpperCase() || 'GENERAL');
                                const accentColor = CATEGORY_COLORS[category] || CATEGORY_COLORS.GENERAL;
                                return (
                                    <View key={goal.id} style={[styles.goalCard, styles.goalCardCompleted, { borderLeftColor: accentColor + '66', borderLeftWidth: 3 }]}>
                                        <TouchableOpacity
                                            style={styles.goalCardBody}
                                            activeOpacity={0.7}
                                            onPress={() => openEditGoal(goal)}
                                            accessibilityLabel={`Edit goal: ${goal.title}`}
                                        >
                                            <Text style={[styles.goalCategoryLabel, { color: accentColor + '99' }]}>
                                                {category}
                                            </Text>
                                            <Text style={[styles.goalTitle, styles.goalTitleCompleted]}>{goal.title}</Text>
                                            {goal.description ? (
                                                <Text style={styles.goalDescription}>{goal.description}</Text>
                                            ) : null}
                                            {goal.completed_at ? (
                                                <Text style={styles.goalCompletedDate}>
                                                    Completed {formatCompletedDate(goal.completed_at)}
                                                </Text>
                                            ) : null}
                                        </TouchableOpacity>
                                        <Ionicons name="checkmark-circle" size={28} color="#4caf5088" />
                                    </View>
                                );
                            })}
                            {showCompleted && completedCardGoals.map(square => (
                                <View
                                    key={`card-${square.position}`}
                                    style={[styles.goalCard, styles.goalCardCompleted, { borderLeftColor: '#c9a84c66', borderLeftWidth: 3 }]}
                                >
                                    <TouchableOpacity
                                        style={styles.goalCardBody}
                                        activeOpacity={0.7}
                                        onPress={() => setCardEdit({ square, body: square.body })}
                                        accessibilityLabel={`Edit card goal: ${square.body}`}
                                    >
                                        <Text style={[styles.goalCategoryLabel, { color: '#c9a84c99' }]}>
                                            {cardYear} card · {squareLabel(square.position)}
                                        </Text>
                                        <Text style={[styles.goalTitle, styles.goalTitleCompleted]}>{square.body}</Text>
                                        {square.completed_at ? (
                                            <Text style={styles.goalCompletedDate}>
                                                Completed {formatCompletedDate(square.completed_at)}
                                            </Text>
                                        ) : null}
                                    </TouchableOpacity>
                                    <Ionicons name="checkmark-circle" size={28} color="#4caf5088" />
                                </View>
                            ))}
                        </>
                    )}
                </ScrollView>
            )}

            {/* FAB — journal tab only */}
            {activeTab === 'journal' && (
                <TouchableOpacity style={styles.fab} onPress={() => setShowTypeSelector(true)}>
                    <Text style={styles.fabIcon}>+</Text>
                </TouchableOpacity>
            )}

            {/* Goals toast */}
            {toastMessage ? (
                <Animated.View style={[styles.toast, { opacity: toastOpacity }]}>
                    <Text style={styles.toastText}>{toastMessage}</Text>
                </Animated.View>
            ) : null}

            {/* Type selector modal */}
            <Modal
                visible={showTypeSelector}
                transparent
                animationType="slide"
                onRequestClose={() => setShowTypeSelector(false)}
            >
                <TouchableWithoutFeedback onPress={() => setShowTypeSelector(false)}>
                    <View style={styles.modalOverlay}>
                        <TouchableWithoutFeedback>
                            <View style={styles.typeSelector}>
                                <Text style={styles.typeSelectorTitle}>What are you adding?</Text>
                                {(['reflection', 'quote', 'idea'] as const).map(t => (
                                    <TouchableOpacity
                                        key={t}
                                        style={styles.typeSelectorOption}
                                        onPress={() => selectType(t)}
                                    >
                                        <Text style={styles.typeSelectorOptionText}>
                                            {t === 'reflection' ? '📝 Reflection'
                                                : t === 'quote' ? '📖 Quote'
                                                : '🧠 Idea'}
                                        </Text>
                                        <Text style={styles.typeSelectorOptionDesc}>
                                            {t === 'reflection' ? 'Daily thoughts, free writing'
                                                : t === 'quote' ? 'Passage from a book'
                                                : 'Seed for an essay or project'}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                                <TouchableOpacity style={styles.cancelButton} onPress={() => setShowTypeSelector(false)}>
                                    <Text style={styles.cancelText}>Cancel</Text>
                                </TouchableOpacity>
                            </View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>

            {/* Long-press context menu */}
            <Modal
                visible={!!longPressEntry}
                transparent
                animationType="fade"
                onRequestClose={() => setLongPressEntry(null)}
            >
                <TouchableWithoutFeedback onPress={() => setLongPressEntry(null)}>
                    <View style={styles.modalOverlay}>
                        <TouchableWithoutFeedback>
                            <View style={styles.longPressMenu}>
                                <Text style={styles.longPressMenuTitle} numberOfLines={2}>
                                    {longPressEntry
                                        ? (longPressEntry.content.slice(0, 60) + (longPressEntry.content.length > 60 ? '...' : ''))
                                        : ''}
                                </Text>
                                <TouchableOpacity
                                    style={styles.menuOption}
                                    onPress={() => longPressEntry && openEdit(longPressEntry)}
                                >
                                    <Ionicons name="pencil-outline" size={18} color="#c9a84c" />
                                    <Text style={styles.menuOptionText}>Edit</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.menuOption, styles.menuOptionDestructive]}
                                    onPress={() => longPressEntry && deleteEntry(longPressEntry.id)}
                                >
                                    <Ionicons name="trash-outline" size={18} color="#ff4444" />
                                    <Text style={[styles.menuOptionText, styles.menuOptionTextDestructive]}>Delete</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.cancelButton} onPress={() => setLongPressEntry(null)}>
                                    <Text style={styles.cancelText}>Cancel</Text>
                                </TouchableOpacity>
                            </View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>

            {/* Add Goal modal */}
            <Modal
                visible={showAddModal}
                transparent
                animationType="slide"
                onRequestClose={closeModal}
            >
                <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                >
                    <TouchableWithoutFeedback onPress={closeModal}>
                        <View style={styles.modalOverlay}>
                            <TouchableWithoutFeedback>
                                <View style={styles.modalSheet}>
                                    <Text style={styles.modalTitle}>{editingGoal ? 'Edit Goal' : 'Add Goal'}</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="Title *"
                                        placeholderTextColor="#555"
                                        value={newTitle}
                                        onChangeText={setNewTitle}
                                        autoFocus
                                    />
                                    <TextInput
                                        style={[styles.modalInput, styles.modalInputMultiline]}
                                        placeholder="Description (optional)"
                                        placeholderTextColor="#555"
                                        value={newDescription}
                                        onChangeText={setNewDescription}
                                        multiline
                                        textAlignVertical="top"
                                    />
                                    <TextInput
                                        style={styles.modalInput}
                                        placeholder="Target date: YYYY-MM-DD (optional)"
                                        placeholderTextColor="#555"
                                        value={newTargetDate}
                                        onChangeText={setNewTargetDate}
                                        keyboardType="numbers-and-punctuation"
                                    />
                                    <Text style={styles.categoryPickerLabel}>Category</Text>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.categoryPickerRow}
                                    >
                                        {GOAL_CATEGORIES.map(cat => {
                                            const color = CATEGORY_COLORS[cat];
                                            const isSelected = newCategory === cat;
                                            return (
                                                <TouchableOpacity
                                                    key={cat}
                                                    style={[
                                                        styles.categoryChip,
                                                        { borderColor: color + (isSelected ? 'cc' : '55') },
                                                        isSelected && { backgroundColor: color + '22' },
                                                    ]}
                                                    onPress={() => setNewCategory(cat)}
                                                >
                                                    <Text style={[styles.categoryChipText, { color: isSelected ? color : '#666' }]}>
                                                        {cat}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                    <TouchableOpacity
                                        style={[
                                            styles.saveButton,
                                            (!newTitle.trim() || saving) && styles.saveButtonDisabled,
                                        ]}
                                        onPress={handleAdd}
                                        disabled={!newTitle.trim() || saving}
                                    >
                                        <Text style={styles.saveButtonText}>
                                            {saving ? 'Saving...' : 'Save Goal'}
                                        </Text>
                                    </TouchableOpacity>
                                    {editingGoal?.completed ? (
                                        <TouchableOpacity style={styles.menuOption} onPress={() => reopenGoal(editingGoal)}>
                                            <Ionicons name="refresh-outline" size={18} color="#c9a84c" />
                                            <Text style={styles.menuOptionText}>Mark not done</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                    {editingGoal ? (
                                        <TouchableOpacity
                                            style={[styles.menuOption, styles.menuOptionDestructive]}
                                            onPress={() => confirmDeleteGoal(editingGoal)}
                                        >
                                            <Ionicons name="trash-outline" size={18} color="#ff4444" />
                                            <Text style={[styles.menuOptionText, styles.menuOptionTextDestructive]}>Delete goal</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                    <TouchableOpacity style={styles.cancelButton} onPress={closeModal}>
                                        <Text style={styles.cancelText}>Cancel</Text>
                                    </TouchableOpacity>
                                </View>
                            </TouchableWithoutFeedback>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>
            {/* Edit a goal on the Arete card */}
            <Modal
                visible={!!cardEdit}
                transparent
                animationType="slide"
                onRequestClose={() => setCardEdit(null)}
            >
                <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                >
                    <TouchableWithoutFeedback onPress={() => setCardEdit(null)}>
                        <View style={styles.modalOverlay}>
                            <TouchableWithoutFeedback>
                                <View style={styles.modalSheet}>
                                    <Text style={styles.modalTitle}>
                                        {cardEdit ? `${cardYear} card · ${squareLabel(cardEdit.square.position)}` : ''}
                                    </Text>
                                    <TextInput
                                        style={[styles.modalInput, styles.modalInputMultiline]}
                                        placeholder="A goal for the year"
                                        placeholderTextColor="#555"
                                        value={cardEdit?.body ?? ''}
                                        onChangeText={t => setCardEdit(c => (c ? { ...c, body: t } : c))}
                                        maxLength={MAX_GOAL_LENGTH}
                                        multiline
                                        textAlignVertical="top"
                                        autoFocus
                                    />
                                    <TouchableOpacity
                                        style={[styles.saveButton, !cardEdit?.body.trim() && styles.saveButtonDisabled]}
                                        onPress={() => saveCardEdit()}
                                        disabled={!cardEdit?.body.trim()}
                                    >
                                        <Text style={styles.saveButtonText}>Save</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.menuOption}
                                        onPress={() => saveCardEdit(!cardEdit?.square.completed_at)}
                                        disabled={!cardEdit?.body.trim()}
                                    >
                                        <Ionicons
                                            name={cardEdit?.square.completed_at ? 'refresh-outline' : 'checkmark-circle-outline'}
                                            size={18}
                                            color="#c9a84c"
                                        />
                                        <Text style={styles.menuOptionText}>
                                            {cardEdit?.square.completed_at ? 'Mark not done' : 'Mark done'}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.menuOption}
                                        onPress={() => { setCardEdit(null); router.push('/arete-card' as any); }}
                                    >
                                        <Ionicons name="grid-outline" size={18} color="#c9a84c" />
                                        <Text style={styles.menuOptionText}>Open the card</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.menuOption, styles.menuOptionDestructive]}
                                        onPress={() => cardEdit && clearCardGoal(cardEdit.square)}
                                    >
                                        <Ionicons name="trash-outline" size={18} color="#ff4444" />
                                        <Text style={[styles.menuOptionText, styles.menuOptionTextDestructive]}>Take off card</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.cancelButton} onPress={() => setCardEdit(null)}>
                                        <Text style={styles.cancelText}>Cancel</Text>
                                    </TouchableOpacity>
                                </View>
                            </TouchableWithoutFeedback>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#1a1a2e' },
    scrollView: { flex: 1 },

    // ── Header ───────────────────────────────────────────────────────────────
    header: { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 0 },

    // Tab switcher
    tabRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 14,
    },
    tabButton: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: '#16213e',
        borderWidth: 1,
        borderColor: '#c9a84c22',
        alignItems: 'center',
    },
    tabButtonActive: {
        backgroundColor: '#c9a84c22',
        borderColor: '#c9a84c',
    },
    tabButtonText: {
        color: '#888',
        fontSize: 14,
        fontWeight: '700',
    },
    tabButtonTextActive: {
        color: '#c9a84c',
    },

    // Journal header extras
    searchContainer: {
        backgroundColor: '#16213e', borderRadius: 12, padding: 10,
        flexDirection: 'row', alignItems: 'center', gap: 8,
        marginBottom: 10, borderWidth: 1, borderColor: '#c9a84c22',
    },
    searchInput: { flex: 1, color: '#fff', fontSize: 14 },
    filterBar: { marginBottom: 6 },
    filterBarContent: { paddingRight: 8, gap: 8, paddingBottom: 10 },
    filterChip: {
        paddingVertical: 6, paddingHorizontal: 14, borderRadius: 20,
        backgroundColor: '#16213e', borderWidth: 1, borderColor: '#c9a84c22',
    },
    filterChipActive: { backgroundColor: '#c9a84c33', borderColor: '#c9a84c' },
    filterChipText: { color: '#888', fontSize: 13, fontWeight: '600' },
    filterChipTextActive: { color: '#c9a84c' },

    // Goals header extras
    goalsSubHeader: {
        marginBottom: 10,
    },
    areteCardEntry: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: 'rgba(201,168,76,0.08)',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(201,168,76,0.35)',
        padding: 14,
        marginBottom: 16,
    },
    areteCardLetters: {
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(201,168,76,0.5)',
        paddingHorizontal: 8,
        paddingVertical: 6,
    },
    areteCardLettersText: { color: '#c9a84c', fontSize: 12, fontWeight: '800', letterSpacing: 2 },
    areteCardTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
    areteCardSub: { color: '#9aa0a6', fontSize: 12, marginTop: 2 },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#c9a84c',
        borderRadius: 10,
        paddingVertical: 10,
    },
    addButtonText: { color: '#1a1a2e', fontWeight: '700', fontSize: 13 },

    // ── Daily Dispatch card ────────────────────────────────────────────────────
    dispatchCard: {
        backgroundColor: '#1f2a4a', borderRadius: 14, padding: 16,
        marginBottom: 14, borderWidth: 1, borderColor: '#c9a84c55',
    },
    dispatchHeaderRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6,
    },
    dispatchEyebrow: {
        color: '#c9a84c', fontSize: 11, fontWeight: '700',
        textTransform: 'uppercase', letterSpacing: 0.8, flex: 1,
    },
    dispatchTitle: { color: '#fff', fontSize: 16, fontWeight: '700', lineHeight: 22, marginBottom: 4 },
    dispatchTeaser: { color: '#ccc', fontSize: 14, lineHeight: 21 },
    dispatchReadMore: { color: '#c9a84c', fontSize: 13, fontWeight: '700', marginTop: 10, textAlign: 'right' },

    // ── Weekly Insight card ────────────────────────────────────────────────────
    insightCard: {
        backgroundColor: '#241f3d', borderRadius: 14, padding: 16,
        marginBottom: 14, borderWidth: 1, borderColor: '#7b5ea755',
    },
    insightTheme: {
        color: '#b39ddb', fontSize: 13, fontWeight: '700',
        fontStyle: 'italic', marginBottom: 6,
    },
    insightText: { color: '#ccc', fontSize: 14, lineHeight: 22 },
    insightTeaseNote: { color: '#9aa0a6', fontSize: 13, lineHeight: 19, marginTop: 8 },

    // ── Journal feed ─────────────────────────────────────────────────────────
    feedContent: { padding: 16, paddingTop: 10, paddingBottom: 100 },
    emptyContainer: { alignItems: 'center', paddingTop: 60, gap: 10 },
    emptyText: { color: '#888', fontSize: 18, fontWeight: '600' },
    emptySubtext: { color: '#555', fontSize: 14, textAlign: 'center', lineHeight: 22, paddingHorizontal: 20 },
    entryCard: {
        backgroundColor: '#16213e', borderRadius: 14, padding: 16,
        marginBottom: 12, borderWidth: 1, borderColor: '#c9a84c22',
    },
    entryMeta: {
        flexDirection: 'row', alignItems: 'center',
        justifyContent: 'space-between', marginBottom: 8,
    },
    typeBadge: { color: '#c9a84c', fontSize: 12, fontWeight: '700' },
    entryDate: { color: '#555', fontSize: 11 },
    entryContent: { fontSize: 14, lineHeight: 22 },
    entryContentPreview: { color: '#ccc' },
    entryContentFull: { color: '#fff' },
    quoteFooterRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 },
    quoteBook: { color: '#c9a84c', fontSize: 12, fontWeight: '600' },
    quoteAuthor: { color: '#888', fontSize: 12 },
    quoteBookPreview: { color: '#c9a84c88', fontSize: 12, marginTop: 4 },
    entryPrompt: { color: '#888', fontSize: 13, fontStyle: 'italic', marginBottom: 6, lineHeight: 20 },

    // FAB
    fab: {
        position: 'absolute', bottom: 24, right: 24,
        backgroundColor: '#c9a84c', width: 56, height: 56, borderRadius: 28,
        alignItems: 'center', justifyContent: 'center',
        elevation: 6,
        shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6,
    },
    fabIcon: { color: '#1a1a2e', fontSize: 28, fontWeight: 'bold', lineHeight: 34 },

    // ── Goals feed ───────────────────────────────────────────────────────────
    goalsContent: { padding: 16, paddingBottom: 48 },
    sectionLabel: {
        color: '#c9a84c',
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1.2,
        marginBottom: 10,
        marginTop: 4,
    },
    goalCard: {
        backgroundColor: '#16213e',
        borderRadius: 14,
        padding: 18,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#c9a84c22',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        overflow: 'hidden',
    },
    goalCardCompleted: {
        borderColor: '#4caf5022',
        opacity: 0.7,
    },
    goalCardBody: { flex: 1, gap: 4 },
    goalCategoryLabel: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 2,
    },
    goalTitle: { color: '#fff', fontSize: 16, fontWeight: '600', lineHeight: 22 },
    goalTitleCompleted: { color: '#888', textDecorationLine: 'line-through' },
    goalDescription: { color: '#888', fontSize: 13, lineHeight: 20 },
    goalDate: { color: '#c9a84c', fontSize: 12, marginTop: 2 },
    goalCompletedDate: { color: '#555', fontSize: 12, marginTop: 2 },
    statusPill: {
        borderRadius: 20,
        borderWidth: 1,
        paddingVertical: 5,
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 80,
    },
    statusPillText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.5,
        textAlign: 'center',
    },
    completedToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        paddingHorizontal: 4,
        marginTop: 4,
        borderTopWidth: 1,
        borderTopColor: '#c9a84c11',
    },
    completedToggleText: { color: '#888', fontSize: 14 },

    // Toast
    toast: {
        position: 'absolute',
        bottom: 36,
        alignSelf: 'center',
        backgroundColor: '#16213e',
        borderRadius: 20,
        paddingVertical: 10,
        paddingHorizontal: 22,
        borderWidth: 1,
        borderColor: '#c9a84c44',
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
    },
    toastText: { color: '#c9a84c', fontSize: 14, fontWeight: '600' },

    // ── Modals ───────────────────────────────────────────────────────────────
    modalOverlay: {
        flex: 1, backgroundColor: '#000000aa',
        justifyContent: 'flex-end',
    },
    typeSelector: {
        backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20,
        padding: 24, paddingBottom: 40, gap: 8,
    },
    typeSelectorTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8 },
    typeSelectorOption: {
        backgroundColor: '#1a1a2e', borderRadius: 14, padding: 16,
        borderWidth: 1, borderColor: '#c9a84c22',
    },
    typeSelectorOptionText: { color: '#c9a84c', fontSize: 16, fontWeight: '700', marginBottom: 4 },
    typeSelectorOptionDesc: { color: '#888', fontSize: 13 },
    cancelButton: { padding: 14, alignItems: 'center', marginTop: 4 },
    cancelText: { color: '#888', fontSize: 15 },
    longPressMenu: {
        backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20,
        padding: 20, paddingBottom: 40, gap: 4,
    },
    longPressMenuTitle: { color: '#888', fontSize: 13, marginBottom: 12, paddingHorizontal: 4 },
    menuOption: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        padding: 16, borderRadius: 12, backgroundColor: '#1a1a2e',
    },
    menuOptionDestructive: { backgroundColor: '#ff444411' },
    menuOptionText: { color: '#c9a84c', fontSize: 15, fontWeight: '600' },
    menuOptionTextDestructive: { color: '#ff4444' },
    modalSheet: {
        backgroundColor: '#16213e',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 24,
        paddingBottom: 40,
        gap: 12,
    },
    modalTitle: { color: '#c9a84c', fontSize: 20, fontWeight: '700', marginBottom: 4 },
    modalInput: {
        backgroundColor: '#1a1a2e',
        color: '#fff',
        borderRadius: 12,
        padding: 14,
        fontSize: 15,
        borderWidth: 1,
        borderColor: '#c9a84c33',
    },
    modalInputMultiline: { minHeight: 80, textAlignVertical: 'top' },
    categoryPickerLabel: {
        color: '#888',
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 2,
    },
    categoryPickerRow: {
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 4,
    },
    categoryChip: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 20,
        borderWidth: 1,
        backgroundColor: 'transparent',
    },
    categoryChipText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    saveButton: {
        backgroundColor: '#c9a84c',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
        marginTop: 4,
    },
    saveButtonDisabled: { backgroundColor: '#c9a84c55' },
    saveButtonText: { color: '#1a1a2e', fontWeight: '700', fontSize: 15 },

    // ── Input form sub-screen ────────────────────────────────────────────────
    formHeader: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 14,
        borderBottomWidth: 1, borderBottomColor: '#c9a84c22',
    },
    backButton: { padding: 4, width: 40 },
    formTitle: { color: '#fff', fontSize: 16, fontWeight: '700', flex: 1, textAlign: 'center' },
    saveButtonHeader: {
        backgroundColor: '#c9a84c', borderRadius: 10,
        paddingVertical: 8, paddingHorizontal: 16,
    },
    saveButtonHeaderText: { color: '#1a1a2e', fontWeight: '700', fontSize: 14 },
    formContent: { padding: 20, paddingTop: 16, paddingBottom: 40 },
    largeInput: {
        backgroundColor: '#16213e', borderRadius: 14, padding: 16,
        color: '#fff', fontSize: 15, minHeight: 180, lineHeight: 24,
        borderWidth: 1, borderColor: '#c9a84c33', marginBottom: 12,
    },
    smallInput: {
        backgroundColor: '#16213e', borderRadius: 12, padding: 14,
        color: '#fff', fontSize: 14, borderWidth: 1, borderColor: '#c9a84c22', marginBottom: 10,
    },

    // ── Source field ─────────────────────────────────────────────────────────
    sourceLabel: { color: '#888', fontSize: 12, fontWeight: '600', marginBottom: 6, marginTop: 2 },
    sourceButton: {
        backgroundColor: '#16213e', borderRadius: 12, padding: 14,
        borderWidth: 1, borderColor: '#c9a84c22', marginBottom: 10,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    },
    sourceButtonPlaceholderText: { color: '#555', fontSize: 14, flex: 1 },
    sourceButtonValueText: { color: '#fff', fontSize: 14, flex: 1 },
    backToListLink: { marginBottom: 10, marginTop: -4 },
    backToListText: { color: '#c9a84c', fontSize: 13 },

    // ── Source picker sheet ───────────────────────────────────────────────────
    sourcePickerSheet: {
        backgroundColor: '#16213e', borderTopLeftRadius: 20, borderTopRightRadius: 20,
        padding: 24, paddingBottom: 40, maxHeight: '70%',
    },
    sourcePickerOption: {
        paddingVertical: 12, paddingHorizontal: 4,
        borderBottomWidth: 1, borderBottomColor: '#c9a84c11',
    },
    sourcePickerOptionActive: { backgroundColor: '#c9a84c11', borderRadius: 8 },
    sourcePickerOptionText: { color: '#888', fontSize: 15 },
    sourcePickerBookTitle: { color: '#fff', fontSize: 14, fontWeight: '600' },
    sourcePickerBookAuthor: { color: '#888', fontSize: 12, marginTop: 2 },
    sourcePickerCustomOption: { marginTop: 4 },
    sourcePickerCustomText: { color: '#c9a84c', fontSize: 14, fontWeight: '600' },
});
