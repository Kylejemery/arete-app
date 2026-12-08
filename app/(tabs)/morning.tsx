import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
    Alert,
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useSwipeNavigation } from '../../hooks/useSwipeNavigation';
import CounselorText from '../../components/CounselorText';
import CheckinPremiumCard from '../../components/CheckinPremiumCard';
import { sendCheckInToCabinet } from '../../services/claudeService';
import { logEvent } from '@/lib/events';
import { intentionQuestion } from '@/lib/intentionQuestion';
import { morningDefaultsFor } from '@/lib/checkinDefaults';
import { supabase } from '@/lib/supabase';
import {
  getTodayCheckin,
  getUserSettings,
  upsertTodayCheckin,
  incrementStreak,
  getRoutineTemplates,
  addRoutineTemplate,
  deleteRoutineTemplate,
  type RoutineTemplate,
} from '@/lib/db';

const affirmations = [
  "Confine yourself to the present. — Marcus Aurelius",
  "Do not indulge in expectations — meet each moment. — Epictetus",
  "It is not the man who has too little, but the man who craves more, that is poor. — Seneca",
  "You have power over your mind, not outside events. — Marcus Aurelius",
  "Seek not the good in external things; seek it in yourself. — Epictetus",
  "He is a wise man who does not grieve for the things which he has not, but rejoices for those which he has. — Epictetus",
  "Begin at once to live, and count each separate day as a separate life. — Seneca",
];

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function templateToTask(t: RoutineTemplate) {
  const task: { id: string; title: string; done: boolean; note?: string } = {
    id: t.id,
    title: t.emoji ? `${t.emoji} ${t.title}` : t.title,
    done: false,
  };
  if (t.title === 'Train') {
    task.note = 'Boxing, running, or movement';
  }
  return task;
}

export default function MorningScreen() {
  const router = useRouter();
  const swipeHandlers = useSwipeNavigation('/morning');
  const [tasks, setTasks] = useState<any[]>([]);
  const [cacheLoaded, setCacheLoaded] = useState(false);
  const [templates, setTemplates] = useState<RoutineTemplate[]>([]);
  const [newTask, setNewTask] = useState('');
  const [affirmation, setAffirmation] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [checkinResponse, setCheckinResponse] = useState<string | null>(null);
  const [checkinLoading, setCheckinLoading] = useState(false);
  // The morning is done but the Cabinet's reply never arrived: offer a retry.
  const [checkinFailed, setCheckinFailed] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskEmoji, setNewTaskEmoji] = useState('');
  const [intention, setIntention] = useState('');
  // Activation Part 5: the intention is asked as a question in the voice of
  // today's daily-question counselor, else the first member of the Cabinet.
  const [intentionAsk, setIntentionAsk] = useState(intentionQuestion(null));
  const intentionSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingIntention = useRef<string | null>(null);
  const taskSaveChain = useRef<Promise<void>>(Promise.resolve());
  const swipeableRefs = useRef<Record<string, Swipeable | null>>({});

  useFocusEffect(
    useCallback(() => {
      loadTasks();
      setAffirmation(getDailyAffirmation());
    }, [])
  );

  const getDailyAffirmation = () => {
    const day = new Date().getDay();
    return affirmations[day];
  };

  const loadTasks = async () => {
    // Step 1: paint from cache only if it's from today (avoids stale crossed-off items)
    try {
      const cached = await AsyncStorage.getItem('arete:morning_tasks');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (!Array.isArray(parsed) && parsed.date === localToday()) {
          setTasks(parsed.tasks);
          setCacheLoaded(true);
        }
        // Old array format or different day: skip — skeleton stays until Step 2
      }
    } catch {}

    // Step 2: fresh fetch
    try {
      let tmpl = await getRoutineTemplates('morning');
      if (tmpl.length === 0) {
        const alreadySeeded = await AsyncStorage.getItem('morning_defaults_seeded');
        if (!alreadySeeded) {
          // Run B, Part B4: neutral defaults for new accounts; older
          // accounts keep the defaults they have always had.
          const { data: { user } } = await supabase.auth.getUser();
          const defaults = morningDefaultsFor(user?.created_at ?? null);
          for (const [i, d] of defaults.entries()) {
            await addRoutineTemplate('morning', d.title, d.emoji, i);
          }
          await AsyncStorage.setItem('morning_defaults_seeded', 'true');
          tmpl = await getRoutineTemplates('morning');
        }
      } else {
        // Mark existing users with templates as seeded so we never re-seed if they clear their list
        AsyncStorage.getItem('morning_defaults_seeded').then(v => {
          if (!v) AsyncStorage.setItem('morning_defaults_seeded', 'true').catch(() => {});
        }).catch(() => {});
      }
      setTemplates(tmpl);

      const checkin = await getTodayCheckin();
      let freshTasks: any[];
      if (checkin?.morning_tasks && checkin.morning_tasks.length > 0) {
        if (checkin.check_in_date === localToday()) {
          freshTasks = checkin.morning_tasks as any[];
        } else {
          freshTasks = tmpl.map(templateToTask);
          await upsertTodayCheckin({ morning_tasks: freshTasks, morning_done: false });
        }
      } else {
        freshTasks = tmpl.map(templateToTask);
      }
      setTasks(freshTasks);
      setCacheLoaded(true);

      if (checkin?.cabinet_morning_response) {
        setCheckinResponse(checkin.cabinet_morning_response);
        setCheckinFailed(false);
      } else if (checkin?.morning_done) {
        // Finished earlier today with no reply on the row: the call failed
        // then. Nothing was saved, so it can be asked again.
        setCheckinFailed(true);
      }

      // Today's intention lives on today's row (shared with the web app), so
      // it is blank each new day rather than carrying yesterday's forward.
      if (pendingIntention.current === null) {
        setIntention(checkin?.intention ?? '');
      }
      {
        let counselorId: string | null = (checkin as { daily_question_counselor?: string | null } | null)?.daily_question_counselor ?? null;
        if (!counselorId) {
          const settings = await getUserSettings().catch(() => null);
          counselorId = Array.isArray(settings?.cabinet_members) && settings!.cabinet_members.length > 0 ? settings!.cabinet_members[0] : null;
        }
        setIntentionAsk(intentionQuestion(counselorId));
      }

      // Step 3: write date-stamped cache
      try {
        await AsyncStorage.setItem('arete:morning_tasks', JSON.stringify({ date: localToday(), tasks: freshTasks }));
      } catch {}
    } catch (e) {
      console.error(e);
      setCacheLoaded(true); // don't leave skeleton stuck on error
    }
  };

  const saveTasks = async (updatedTasks: any[]) => {
    const allDone = updatedTasks.length > 0 && updatedTasks.every(t => t.done);
    // R15: writes run one after another on this chain. Two quick taps used to
    // fire two upserts at once, and when the first landed last the row (and
    // so the check-in) read "1 of 2" while the screen showed 2 of 2.
    const write = taskSaveChain.current.then(async () => {
      await upsertTodayCheckin({ morning_tasks: updatedTasks, morning_done: allDone });
      try { await AsyncStorage.setItem('arete:morning_tasks', JSON.stringify({ date: localToday(), tasks: updatedTasks })); } catch {}
    }).catch(e => { console.error(e); });
    taskSaveChain.current = write;
    await write;
    if (allDone) {
      await updateStreak();
      const checkin = await getTodayCheckin();
      if (!checkin?.cabinet_morning_response) {
        await requestCabinetReply(false, updatedTasks);
      } else {
        logEvent('checkin_completed', { kind: 'morning', cabinet_replied: true, repeat: true });
      }
    }
  };

  // Ask the Cabinet to answer the finished morning. Only a real reply is ever
  // written to cabinet_morning_response, so after a failure the column is
  // still null and the Retry button (isRetry) can ask again.
  const requestCabinetReply = async (isRetry: boolean, tasksNow: any[] = tasks) => {
    setCheckinLoading(true);
    setCheckinFailed(false);
    setCheckinResponse(null);
    // R15: let every pending tick land, then send what the screen shows
    // rather than re-reading the row.
    await taskSaveChain.current;
    const result = await sendCheckInToCabinet('morning', { affirmation, tasks: tasksNow, intention });
    setCheckinLoading(false);
    if (result.ok) {
      setCheckinResponse(result.text);
      await upsertTodayCheckin({ cabinet_morning_response: result.text });
    } else {
      setCheckinFailed(true);
      logEvent('checkin_cabinet_failed', { kind: 'morning', reason: result.reason, status: result.status });
    }
    if (!isRetry || result.ok) logEvent('checkin_completed', { kind: 'morning', cabinet_replied: result.ok, retry: isRetry });
  };

  const updateStreak = async () => {
    await incrementStreak();
  };

  // Persist the intention to today's check_ins row: debounced while typing,
  // flushed when the field loses focus.
  const flushIntention = async () => {
    if (intentionSaveTimer.current) {
      clearTimeout(intentionSaveTimer.current);
      intentionSaveTimer.current = null;
    }
    const value = pendingIntention.current;
    pendingIntention.current = null;
    if (value === null) return;
    await upsertTodayCheckin({ intention: value.trim() || null });
  };

  const saveIntention = (value: string) => {
    setIntention(value);
    pendingIntention.current = value;
    if (intentionSaveTimer.current) clearTimeout(intentionSaveTimer.current);
    intentionSaveTimer.current = setTimeout(() => { flushIntention(); }, 600);
  };

  const applyToggle = async (id: string) => {
    const updated = tasks.map(t => t.id === id ? { ...t, done: !t.done } : t);
    setTasks(updated);
    await saveTasks(updated);
  };

  const toggleTask = async (id: string) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    // Checking is a single tap; unchecking a completed discipline requires
    // confirmation so a stray tap can't accidentally wipe it out.
    if (task.done) {
      Alert.alert('Uncheck this discipline?', `"${task.title}" is marked done.`, [
        { text: 'Keep it done', style: 'cancel' },
        { text: 'Uncheck', style: 'destructive', onPress: () => applyToggle(id) },
      ]);
      return;
    }
    await applyToggle(id);
  };

  const addTask = async () => {
    if (newTask.trim()) {
      const newTaskObj = { id: Date.now().toString(), title: newTask.trim(), done: false };
      const updated = [...tasks, newTaskObj];
      setTasks(updated);
      await saveTasks(updated);
      setNewTask('');
      setShowInput(false);
    }
  };

  const deleteTask = (id: string) => {
    Alert.alert('Remove Discipline', 'Are you sure you want to remove this discipline?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive', onPress: async () => {
          const updated = tasks.filter(t => t.id !== id);
          setTasks(updated);
          await saveTasks(updated);
        }
      },
    ]);
  };

  const handleDeleteTemplate = async (id: string) => {
    await deleteRoutineTemplate(id);
    setTemplates(prev => prev.filter(t => t.id !== id));
  };

  const handleAddTemplate = async () => {
    if (!newTaskTitle.trim()) return;
    const added = await addRoutineTemplate('morning', newTaskTitle.trim(), newTaskEmoji.trim() || undefined, templates.length);
    if (added) {
      setTemplates(prev => [...prev, added]);
      setNewTaskTitle('');
      setNewTaskEmoji('');
    }
  };

  const renderRightActions = (taskId: string) => (
    <TouchableOpacity
      style={styles.swipeDeleteAction}
      onPress={() => {
        swipeableRefs.current[taskId]?.close();
        deleteTask(taskId);
      }}
    >
      <Ionicons name="trash-outline" size={22} color="#c9a84cb3" />
    </TouchableOpacity>
  );

  const completedCount = tasks.filter(t => t.done).length;
  const totalCount = tasks.length;
  const progressPercent = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  return (
    <SafeAreaView style={styles.container} {...swipeHandlers}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* Header */}
        <View style={styles.headerRow}>
          <Text style={styles.title}>Morning Routine ☀️</Text>
          <View style={styles.headerRight}>
            <View style={styles.badgeRow}>
              <Text style={styles.badge}>{completedCount}/{totalCount}</Text>
            </View>
            <TouchableOpacity onPress={() => setShowEditModal(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="pencil-outline" size={18} color="#c9a84c88" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Affirmation */}
        <View style={styles.affirmationContainer}>
          <Ionicons name="sunny-outline" size={20} color="#c9a84c" />
          <Text style={styles.affirmation}>"{affirmation}"</Text>
        </View>

        {/* Today's Intention */}
        <View style={styles.intentionCard}>
          <View style={styles.intentionHeader}>
            <Ionicons name="sparkles-outline" size={16} color="#c9a84c" />
            <Text style={styles.intentionLabel}>{intentionAsk.name.toUpperCase()} ASKS</Text>
          </View>
          <Text style={styles.intentionQuestion}>{intentionAsk.question}</Text>
          <TextInput
            style={styles.intentionInput}
            placeholder="One sentence is enough."
            placeholderTextColor="#555"
            value={intention}
            onChangeText={saveIntention}
            onBlur={flushIntention}
            multiline
            blurOnSubmit
            returnKeyType="done"
          />
        </View>

        {/* Progress Bar */}
        <View style={styles.progressContainer}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressText}>Today's Progress</Text>
            <Text style={styles.progressPercent}>{Math.round(progressPercent)}%</Text>
          </View>
          <View style={styles.progressBarBackground}>
            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
          </View>
        </View>

        {/* Tasks */}
        <View style={styles.tasksContainer}>
          {!cacheLoaded ? (
            [0, 1, 2].map(i => <View key={i} style={styles.taskSkeleton} />)
          ) : (
            tasks.map(task => (
              <Swipeable
                key={task.id}
                ref={(ref) => { swipeableRefs.current[task.id] = ref; }}
                renderRightActions={() => renderRightActions(task.id)}
                overshootRight={false}
              >
                <TouchableOpacity
                  style={[styles.taskCard, task.done && styles.taskCardDone]}
                  onPress={() => toggleTask(task.id)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={task.done ? 'checkmark-circle' : 'ellipse-outline'}
                    size={26}
                    color={task.done ? '#1a1a2e' : '#c9a84c'}
                  />
                  <View style={styles.taskTextBlock}>
                    <Text style={[styles.taskText, task.done && styles.taskTextDone]}>
                      {task.title}
                    </Text>
                    {task.note ? (
                      <Text style={[styles.taskNote, task.done && styles.taskNoteDone]}>
                        {task.note}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              </Swipeable>
            ))
          )}
        </View>

        {/* Add Task */}
        {showInput ? (
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Name your discipline..."
              placeholderTextColor="#555"
              value={newTask}
              onChangeText={setNewTask}
              autoFocus
            />
            <View style={styles.inputButtons}>
              <TouchableOpacity style={styles.cancelButton} onPress={() => setShowInput(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.addConfirmButton} onPress={addTask}>
                <Text style={styles.addConfirmText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity style={styles.addButton} onPress={() => setShowInput(true)}>
            <Ionicons name="add-circle-outline" size={22} color="#c9a84c" />
            <Text style={styles.addButtonText}>Add Discipline</Text>
          </TouchableOpacity>
        )}

        {/* All Done */}
        {completedCount === totalCount && totalCount > 0 && (
          <View style={styles.allDoneContainer}>
            <Text style={styles.allDoneEmoji}>🏛️</Text>
            <Text style={styles.allDoneText}>Morning Complete</Text>
            <Text style={styles.allDoneSubtext}>The morning belongs to the disciplined.</Text>
          </View>
        )}

        {/* Cabinet Check-in */}
        {checkinLoading && (
          <View style={styles.checkinLoadingContainer}>
            <ActivityIndicator size="small" color="#c9a84c" />
            <Text style={styles.checkinLoadingText}>The Cabinet is responding…</Text>
          </View>
        )}
        {checkinFailed && !checkinLoading && !checkinResponse && (
          <View style={styles.checkinCard}>
            <Text style={styles.checkinLabel}>🏛️ The Cabinet</Text>
            <Text style={[styles.checkinResponse, { color: '#888' }]}>The Cabinet could not answer just now.</Text>
            <TouchableOpacity
              style={{
                alignSelf: 'flex-start',
                marginTop: 12,
                backgroundColor: '#c9a84c22',
                borderWidth: 1,
                borderColor: '#c9a84c88',
                borderRadius: 10,
                paddingVertical: 10,
                paddingHorizontal: 28,
              }}
              onPress={() => requestCabinetReply(true)}
              activeOpacity={0.8}
            >
              <Text style={{ color: '#c9a84c', fontSize: 15, fontWeight: '600' }}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        {checkinResponse && !checkinLoading && (
          <View style={styles.checkinCard}>
            <Text style={styles.checkinLabel}>🏛️ The Cabinet</Text>
            <CounselorText text={checkinResponse} style={styles.checkinResponse} />
            {/* R8: a reply that ends in a question wants an answer; otherwise a
                quiet pointer to tonight. */}
            {checkinResponse.trim().endsWith('?') ? (
              <TouchableOpacity
                style={styles.continueButton}
                onPress={() => {
                  logEvent('checkin_continue_tapped', { kind: 'morning' });
                  router.push({ pathname: '/(tabs)/cabinet', params: { morningMessage: checkinResponse, cabinetSeed: '1' } } as any);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.continueButtonText}>Continue in the Cabinet</Text>
              </TouchableOpacity>
            ) : (
              <>
                <Text style={styles.closeTonight}>Close the day with them tonight.</Text>
                <TouchableOpacity
                  style={styles.checkinLink}
                  onPress={() => router.push({ pathname: '/(tabs)/cabinet', params: { morningMessage: checkinResponse } } as any)}
                >
                  <Text style={styles.checkinLinkText}>View in Cabinet →</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
        {/* Free members only: what Premium would add to this check-in. */}
        {checkinResponse && !checkinLoading && <CheckinPremiumCard kind="morning" />}

        </ScrollView>
      </KeyboardAvoidingView>

      {/* Edit Routine Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={80}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Morning Routine</Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <Ionicons name="close" size={24} color="#c9a84c" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {templates.map(t => (
                <View key={t.id} style={styles.modalTemplateRow}>
                  <Text style={styles.modalTemplateText}>
                    {t.emoji ? `${t.emoji} ${t.title}` : t.title}
                  </Text>
                  <TouchableOpacity onPress={() => handleDeleteTemplate(t.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="trash-outline" size={20} color="#c9a84c88" />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalAddRow}>
              <TextInput
                style={styles.modalEmojiInput}
                placeholder="😊"
                placeholderTextColor="#555"
                value={newTaskEmoji}
                onChangeText={setNewTaskEmoji}
                maxLength={2}
              />
              <TextInput
                style={styles.modalTitleInput}
                placeholder="Task name..."
                placeholderTextColor="#555"
                value={newTaskTitle}
                onChangeText={setNewTaskTitle}
                onSubmitEditing={handleAddTemplate}
                returnKeyType="done"
              />
              <TouchableOpacity style={styles.modalAddButton} onPress={handleAddTemplate}>
                <Ionicons name="add" size={22} color="#1a1a2e" />
              </TouchableOpacity>
            </View>
          </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  content: {
    padding: 25,
    paddingTop: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#c9a84c',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badgeRow: {
    backgroundColor: '#c9a84c22',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#c9a84c55',
  },
  badge: {
    color: '#c9a84c',
    fontWeight: 'bold',
    fontSize: 14,
  },
  affirmationContainer: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    padding: 18,
    marginBottom: 22,
    borderLeftWidth: 3,
    borderLeftColor: '#c9a84c',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  affirmation: {
    color: '#c9a84c',
    fontSize: 14,
    fontStyle: 'italic',
    flex: 1,
    lineHeight: 22,
  },
  intentionCard: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    padding: 16,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: '#c9a84c33',
  },
  intentionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  intentionQuestion: {
    color: '#e0e0e0',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 8,
  },
  intentionLabel: {
    color: '#c9a84c',
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: '600',
  },
  intentionInput: {
    color: '#fff',
    fontSize: 16,
    fontStyle: 'italic',
    lineHeight: 22,
    minHeight: 44,
    padding: 0,
    textAlignVertical: 'top',
  },
  progressContainer: {
    marginBottom: 22,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  progressText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  progressPercent: {
    color: '#c9a84c',
    fontSize: 15,
    fontWeight: 'bold',
  },
  progressBarBackground: {
    backgroundColor: '#0d1526',
    borderRadius: 10,
    height: 12,
    overflow: 'hidden',
  },
  progressBarFill: {
    backgroundColor: '#c9a84c',
    height: '100%',
    borderRadius: 10,
  },
  tasksContainer: {
    gap: 12,
    marginBottom: 20,
  },
  taskSkeleton: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    height: 62,
    opacity: 0.4,
  },
  taskCard: {
    flex: 1,
    backgroundColor: '#16213e',
    borderRadius: 14,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: '#c9a84c33',
  },
  taskCardDone: {
    backgroundColor: '#c9a84c',
    borderColor: '#c9a84c',
  },
  taskTextBlock: {
    flex: 1,
  },
  taskText: {
    color: '#fff',
    fontSize: 16,
  },
  taskTextDone: {
    color: '#1a1a2e',
    fontWeight: 'bold',
    textDecorationLine: 'line-through',
  },
  taskNote: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },
  taskNoteDone: {
    color: '#1a1a2e99',
  },
  swipeDeleteAction: {
    backgroundColor: '#1e2d4a',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    width: 70,
    marginLeft: 8,
  },
  inputContainer: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    padding: 16,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#c9a84c',
  },
  input: {
    color: '#fff',
    fontSize: 16,
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#c9a84c33',
  },
  inputButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelButton: {
    padding: 10,
    paddingHorizontal: 18,
  },
  cancelText: {
    color: '#888',
    fontSize: 14,
  },
  addConfirmButton: {
    backgroundColor: '#c9a84c',
    padding: 10,
    paddingHorizontal: 24,
    borderRadius: 10,
  },
  addConfirmText: {
    color: '#1a1a2e',
    fontWeight: 'bold',
    fontSize: 14,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#c9a84c44',
    borderStyle: 'dashed',
    justifyContent: 'center',
    marginBottom: 20,
  },
  addButtonText: {
    color: '#c9a84c',
    fontSize: 15,
    fontWeight: '600',
  },
  allDoneContainer: {
    backgroundColor: '#16213e',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#c9a84c',
    marginBottom: 20,
    gap: 6,
  },
  allDoneEmoji: {
    fontSize: 36,
  },
  allDoneText: {
    color: '#c9a84c',
    fontSize: 18,
    fontWeight: 'bold',
  },
  allDoneSubtext: {
    color: '#fff',
    fontSize: 14,
  },
  checkinLoadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  checkinLoadingText: {
    color: '#888',
    fontSize: 14,
    fontStyle: 'italic',
  },
  checkinCard: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#c9a84c55',
  },
  checkinLabel: {
    color: '#c9a84c',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  checkinResponse: {
    color: '#e0e0e0',
    fontSize: 15,
    lineHeight: 23,
    marginBottom: 14,
  },
  checkinLink: {
    alignSelf: 'flex-end',
  },
  checkinLinkText: {
    color: '#c9a84c',
    fontSize: 14,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: '#000000aa',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#16213e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    color: '#c9a84c',
    fontSize: 18,
    fontWeight: 'bold',
  },
  modalList: {
    flexGrow: 0,
    marginBottom: 16,
  },
  modalTemplateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#c9a84c22',
  },
  modalTemplateText: {
    color: '#fff',
    fontSize: 15,
    flex: 1,
  },
  modalAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  modalEmojiInput: {
    backgroundColor: '#1a1a2e',
    borderRadius: 10,
    padding: 12,
    color: '#fff',
    fontSize: 16,
    width: 52,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#c9a84c33',
  },
  modalTitleInput: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    borderRadius: 10,
    padding: 12,
    color: '#fff',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#c9a84c33',
  },
  modalAddButton: {
    backgroundColor: '#c9a84c',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButton: {
    marginTop: 12,
    backgroundColor: '#c9a84c',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  continueButtonText: { color: '#1a1a2e', fontSize: 14, fontWeight: '700' },
  closeTonight: { color: '#888', fontSize: 13, fontStyle: 'italic', marginTop: 10 },
});
