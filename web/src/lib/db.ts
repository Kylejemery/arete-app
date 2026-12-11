import { getProfileFacts, completionFieldsFilled, type ProfileFact } from './profileFields'
import { supabase } from './supabase'
import { getDevPremiumOverride } from './devMode'
import { triggerScrollGeneration } from './scrolls'
import type {
  UserSettings,
  JournalEntry,
  ThreadMessage,
  ReadingData,
  Counselor,
  CabinetConversation,
  ConversationMessage,
  Belief,
  Goal,
  Scroll,
} from './types'

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

async function getUserId(): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    return user?.id ?? null
  } catch {
    return null
  }
}

// Returns YYYY-MM-DD in the user's LOCAL timezone (not UTC).
// Using toISOString() was wrong: at 10 pm US Eastern, UTC is already
// the next calendar day, so tasks got written to tomorrow's row and
// would still appear "done" the following morning.
function localDateStr(d: Date = new Date()): string {
  const year  = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day   = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function today(): string {
  return localDateStr()
}

function yesterday(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return localDateStr(d)
}

// ----------------------------------------------------------------
// USER SETTINGS
// ----------------------------------------------------------------

export async function getUserSettings(): Promise<UserSettings | null> {
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .single()
    if (error && error.code !== 'PGRST116') {
      console.error('getUserSettings error:', error)
      return null
    }
    return data ?? null
  } catch (e) {
    console.error('getUserSettings exception:', e)
    return null
  }
}

export async function upsertUserSettings(data: Partial<Omit<UserSettings, 'id' | 'user_id' | 'created_at' | 'updated_at'>>): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const { error } = await supabase
      .from('user_settings')
      .upsert(
        { ...data, user_id: userId, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      )
    if (error) console.error('upsertUserSettings error:', error)
  } catch (e) {
    console.error('upsertUserSettings exception:', e)
  }
}

// ----------------------------------------------------------------
// CHECK-INS (check_ins table)
// ----------------------------------------------------------------

// Yesterday's row, for the Home card (R8).
export async function getYesterdayCheckin(): Promise<Record<string, unknown> | null> {
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', userId)
      .eq('check_in_date', yesterday())
      .maybeSingle()
    if (error) return null
    return data ?? null
  } catch {
    return null
  }
}

export async function getTodayCheckin(): Promise<Record<string, unknown> | null> {
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', userId)
      .eq('check_in_date', today())
      .maybeSingle()
    if (error) {
      console.error('getTodayCheckin error:', error)
      return null
    }
    return data ?? null
  } catch (e) {
    console.error('getTodayCheckin exception:', e)
    return null
  }
}

export async function upsertTodayCheckin(data: Record<string, unknown>): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const { error } = await supabase
      .from('check_ins')
      .upsert(
        { ...data, user_id: userId, check_in_date: today(), updated_at: new Date().toISOString() },
        { onConflict: 'user_id,check_in_date' }
      )
    if (error) console.error('upsertTodayCheckin error:', error)
  } catch (e) {
    console.error('upsertTodayCheckin exception:', e)
  }
}

export async function getDailyQuestionCache(): Promise<{ counselorSlug: string; response: string } | null> {
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('check_ins')
      .select('daily_question_counselor, daily_question_response')
      .eq('user_id', userId)
      .eq('check_in_date', today())
      .maybeSingle()
    if (error) {
      console.error('getDailyQuestionCache error:', error)
      return null
    }
    if (data?.daily_question_counselor && data?.daily_question_response) {
      return { counselorSlug: data.daily_question_counselor as string, response: data.daily_question_response as string }
    }
    return null
  } catch (e) {
    console.error('getDailyQuestionCache exception:', e)
    return null
  }
}

/** @deprecated Use getTodayCheckin + checkin.morning_done / checkin.evening_done */
export async function hasCheckInToday(type: 'morning' | 'evening'): Promise<boolean> {
  const checkin = await getTodayCheckin()
  if (!checkin) return false
  return type === 'morning'
    ? Boolean(checkin.morning_done)
    : Boolean(checkin.evening_done)
}

/** @deprecated Use getTodayCheckin directly */
export async function getLatestCheckIn(type: 'morning' | 'evening'): Promise<{ cabinet_response: string; user_input: string; check_in_date: string } | null> {
  const checkin = await getTodayCheckin()
  if (!checkin) return null
  const done = type === 'morning' ? checkin.morning_done : checkin.evening_done
  if (!done) return null
  const cabinet_response = (type === 'morning'
    ? checkin.cabinet_morning_response
    : checkin.cabinet_evening_response) as string | null
  if (!cabinet_response) return null
  return { cabinet_response, user_input: '', check_in_date: checkin.check_in_date as string }
}

export async function createCheckIn(type: 'morning' | 'evening', _userInput: string, cabinetResponse: string): Promise<void> {
  if (type === 'morning') {
    await upsertTodayCheckin({ cabinet_morning_response: cabinetResponse, morning_done: true })
  } else {
    await upsertTodayCheckin({ cabinet_evening_response: cabinetResponse, evening_done: true })
  }
}

// ----------------------------------------------------------------
// JOURNAL ENTRIES
// ----------------------------------------------------------------

export async function getJournalEntries(): Promise<JournalEntry[]> {
  const userId = await getUserId()
  if (!userId) return []
  try {
    const { data, error } = await supabase
      .from('journal_entries')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    if (error) {
      console.error('getJournalEntries error:', error)
      return []
    }
    return data ?? []
  } catch (e) {
    console.error('getJournalEntries exception:', e)
    return []
  }
}

export async function createJournalEntry(entry: Omit<JournalEntry, 'id' | 'user_id' | 'created_at' | 'updated_at'>): Promise<JournalEntry | null> {
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('journal_entries')
      .insert({ ...entry, user_id: userId })
      .select()
      .single()
    if (error) {
      console.error('createJournalEntry error:', error)
      return null
    }
    return data
  } catch (e) {
    console.error('createJournalEntry exception:', e)
    return null
  }
}

export async function updateJournalEntry(id: string, data: Partial<Omit<JournalEntry, 'id' | 'user_id' | 'created_at'>>): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const { error } = await supabase
      .from('journal_entries')
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
    if (error) console.error('updateJournalEntry error:', error)
  } catch (e) {
    console.error('updateJournalEntry exception:', e)
  }
}

export async function deleteJournalEntry(id: string): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const { error } = await supabase
      .from('journal_entries')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
    if (error) console.error('deleteJournalEntry error:', error)
  } catch (e) {
    console.error('deleteJournalEntry exception:', e)
  }
}

// ----------------------------------------------------------------
// BELIEFS
// ----------------------------------------------------------------

export async function saveBelief(belief: {
  raw_input: string;
  dialogue_history: { role: 'user' | 'cabinet'; content: string; timestamp: number }[];
  encoded_belief: string;
  has_virtue_concern: boolean;
  virtue_concern?: string;
}) {
  const userId = await getUserId();
  if (!userId) return null;
  const { data, error } = await supabase
    .from('beliefs')
    .insert({ ...belief, user_id: userId })
    .select()
    .single();
  if (error) console.error('saveBelief error:', error);
  return data;
}

export async function getLegacyBeliefs() {
  const userId = await getUserId();
  if (!userId) return [];
  const { data, error } = await supabase
    .from('beliefs')
    .select('*')
    .eq('user_id', userId)
    .order('encoded_at', { ascending: false });
  if (error) console.error('getBeliefs error:', error);
  return data ?? [];
}

// ----------------------------------------------------------------
// CABINET CONVERSATIONS
// ----------------------------------------------------------------

export async function saveCabinetConversation(messages: ThreadMessage[]) {
  const userId = await getUserId();
  if (!userId) return null;

  // One solo Cabinet row per user, updated in place, found the same way
  // getCabinetConversation reads it (the mobile app's contract since
  // 2026-09-04). This used to look for a row created today and insert
  // otherwise, so each day opened a fresh row carrying a copy of the whole
  // history. The table now also refuses to fork a thread (trigger
  // cabinet_conversations_one_row_per_thread), but the lookup is still what
  // keeps the row id stable for a shared-session invite.
  const { data: existing, error: lookupError } = await supabase
    .from('cabinet_conversations')
    .select('id')
    .eq('user_id', userId)
    .is('counselor_slugs', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  // A lookup that failed is not a missing row: inserting here would fork
  // the thread.
  if (lookupError) {
    console.error('saveCabinetConversation lookup error:', lookupError);
    throw new Error(`saveCabinetConversation: ${lookupError.message}`);
  }

  if (existing) {
    const { data, error } = await supabase
      .from('cabinet_conversations')
      .update({ messages, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .select()
      .single();
    if (error) console.error('saveCabinetConversation error:', error);
    return data;
  } else {
    const { data, error } = await supabase
      .from('cabinet_conversations')
      .insert({ user_id: userId, messages })
      .select()
      .single();
    if (error) console.error('saveCabinetConversation error:', error);
    return data;
  }
}

export async function getCabinetConversation() {
  const userId = await getUserId();
  if (!userId) return null;
  // The solo group thread only: a counselor thread or a structured
  // conversation row must never be read (or then saved over) as the Cabinet.
  const { data, error } = await supabase
    .from('cabinet_conversations')
    .select('*')
    .eq('user_id', userId)
    .is('counselor_slugs', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  // A failed fetch throws rather than looking like an empty thread: every
  // load-then-save path would otherwise overwrite the history with one line.
  if (error) {
    console.error('getCabinetConversation error:', error);
    throw new Error(`getCabinetConversation: ${error.message}`);
  }
  return data;
}

// The conversation row id doubles as the shared-session id when inviting a
// partner (same contract as the mobile app).
export async function getOrCreateCabinetConversationId(): Promise<string | null> {
  const existing = await getCabinetConversation();
  if (existing?.id) return existing.id as string;
  const created = await saveCabinetConversation([]);
  return (created?.id as string) ?? null;
}

// ----------------------------------------------------------------
// CABINET THREADS
// ----------------------------------------------------------------

export async function getThread(threadId: string): Promise<ThreadMessage[]> {
  if (threadId === 'cabinet') {
    const data = await getCabinetConversation();
    return (data?.messages ?? []) as ThreadMessage[];
  }
  return []
}

export async function upsertThread(threadId: string, messages: ThreadMessage[]): Promise<void> {
  if (threadId === 'cabinet') {
    await saveCabinetConversation(messages);
    return;
  }
  // no-op: other threads are stored locally, not in Supabase
}

// ----------------------------------------------------------------
// READING DATA
// ----------------------------------------------------------------

export async function getReadingData(): Promise<ReadingData | null> {
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('reading_data')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) {
      console.error('getReadingData error:', error)
      return null
    }
    return data ?? null
  } catch (e) {
    console.error('getReadingData exception:', e)
    return null
  }
}

export async function upsertReadingData(data: Partial<Omit<ReadingData, 'id' | 'user_id' | 'created_at' | 'updated_at'>>): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const { error } = await supabase
      .from('reading_data')
      .upsert(
        { ...data, user_id: userId, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      )
    if (error) console.error('upsertReadingData error:', error)
  } catch (e) {
    console.error('upsertReadingData exception:', e)
  }
}

// Sets or clears the daily reading target. Unlike upsertReadingData it says
// whether the save worked, so Focus can tell the reader when it did not.
export async function saveReadingTarget(target: { unit: 'pages' | 'minutes'; amount: number } | null): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false
  try {
    const { error } = await supabase
      .from('reading_data')
      .upsert(
        { reading_target: target, user_id: userId, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      )
    if (error) {
      console.error('saveReadingTarget error:', error)
      return false
    }
    return true
  } catch (e) {
    console.error('saveReadingTarget exception:', e)
    return false
  }
}

// ----------------------------------------------------------------
// CALENDAR DATA
// ----------------------------------------------------------------

export async function getCalendarData(): Promise<Record<string, { morning: boolean; evening: boolean }>> {
  const userId = await getUserId()
  if (!userId) return {}
  try {
    const { data, error } = await supabase
      .from('calendar_data')
      .select('data')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) {
      console.error('getCalendarData error:', error)
      return {}
    }
    return (data?.data as Record<string, { morning: boolean; evening: boolean }>) ?? {}
  } catch (e) {
    console.error('getCalendarData exception:', e)
    return {}
  }
}

export async function upsertCalendarData(calendarData: Record<string, { morning: boolean; evening: boolean }>): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const { error } = await supabase
      .from('calendar_data')
      .upsert(
        { data: calendarData, user_id: userId, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      )
    if (error) console.error('upsertCalendarData error:', error)
  } catch (e) {
    console.error('upsertCalendarData exception:', e)
  }
}

// ----------------------------------------------------------------
// COUNSELORS
// ----------------------------------------------------------------

export const FUTURE_SELF_SLUG = 'futureSelf';

// Default cabinet slugs — matches is_default=true counselors in the DB
const DEFAULT_CABINET_SLUGS = ['marcus-aurelius', 'epictetus', 'david-goggins', 'theodore-roosevelt'];

// Counselors a free tier user may talk to, in the counselors-table spelling
// the web writes to cabinet_members. Mirror of FREE_COUNSELOR_SLUGS in
// lib/db.ts (mobile, short spellings) and server/lib/free-counselors.js,
// which accepts both spellings. Change all three together when a counselor
// moves across the paywall (Epictetus moved behind it on 2026-08-28).
export const FREE_COUNSELOR_SLUGS = ['marcus-aurelius', 'david-goggins', 'theodore-roosevelt'] as const;
// Marcus chairs every Cabinet (retention plan decision D5).
export const CABINET_CHAIR_SLUG = 'marcus-aurelius';
// What web setup writes for a new member (retention plan R10): the three
// free counselors plus Future Self.
export const DEFAULT_WEB_CABINET: string[] = [...FREE_COUNSELOR_SLUGS, FUTURE_SELF_SLUG];

export function isFreeCounselorSlug(slug: string): boolean {
  return (FREE_COUNSELOR_SLUGS as readonly string[]).includes(slug) || slug === FUTURE_SELF_SLUG;
}

// Fetch all counselors from the database
export async function getCounselors(): Promise<Counselor[]> {
  const { data, error } = await supabase
    .from('counselors')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) {
    console.error('getCounselors error:', error);
    return [];
  }
  return (data ?? []) as Counselor[];
}

// Fetch counselors by category
export async function getCounselorsByCategory(category: string): Promise<Counselor[]> {
  const { data, error } = await supabase
    .from('counselors')
    .select('*')
    .eq('category', category)
    .order('sort_order', { ascending: true });
  if (error) {
    console.error('getCounselorsByCategory error:', error);
    return [];
  }
  return (data ?? []) as Counselor[];
}

// Fetch counselors by an array of slugs (the user's current cabinet)
export async function getCounselorsBySlugs(slugs: string[]): Promise<Counselor[]> {
  if (slugs.length === 0) return [];
  const { data, error } = await supabase
    .from('counselors')
    .select('*')
    .in('slug', slugs);
  if (error) {
    console.error('getCounselorsBySlugs error:', error);
    return [];
  }
  return (data ?? []) as Counselor[];
}

// Fetch the user's current cabinet as full Counselor objects
// (Reads from user_settings.cabinet_members, filters out 'futureSelf' which is handled separately)
export async function getUserCabinet(): Promise<Counselor[]> {
  const settings = await getUserSettings();
  const members: string[] = settings?.cabinet_members ?? DEFAULT_CABINET_SLUGS;
  const counselorSlugs = members.filter(m => m !== FUTURE_SELF_SLUG);
  return getCounselorsBySlugs(counselorSlugs);
}

// Save the user's cabinet selection (writes slugs back to cabinet_members)
// futureSelf is always appended automatically
export async function saveCabinetSelection(slugs: string[]): Promise<void> {
  const members = [...slugs.filter(s => s !== FUTURE_SELF_SLUG), FUTURE_SELF_SLUG];
  await upsertUserSettings({ cabinet_members: members });
}

// Fetch the default cabinet (is_default = true counselors)
export async function getDefaultCabinet(): Promise<Counselor[]> {
  const { data, error } = await supabase
    .from('counselors')
    .select('*')
    .eq('is_default', true)
    .order('sort_order', { ascending: true });
  if (error) {
    console.error('getDefaultCabinet error:', error);
    return [];
  }
  return (data ?? []) as Counselor[];
}

// Check if current user is premium.
// Unlocked when:  tier === 'premium' | 'pro' | 'scholar' | is_premium === true
// Locked when:    tier === 'free' AND is_premium === false (or both absent)
export async function getIsPremium(): Promise<boolean> {
  // Dev mode override
  const devOverride = getDevPremiumOverride();
  if (devOverride !== null) return devOverride;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data, error } = await supabase
    .from('profiles')
    .select('is_premium, tier')
    .eq('id', user.id)
    .single();
  if (error) {
    // Falls back to free, which shows a paying member free-tier limits, so
    // never let it happen silently.
    console.error('[getIsPremium] profile read failed, treating as free:', error.message);
    return false;
  }
  return normalizeTier(data?.tier, data?.is_premium) !== 'free';
}

export type SubscriptionTier = 'free' | 'premium' | 'pro';

/**
 * Collapse a raw profiles.tier value into the canonical vocabulary. Mirror of
 * normalizeTier in lib/db.ts (mobile) and the server's normalizeTier, so the
 * three agree (retention plan R12 f): 'arete' and 'scholar' are legacy
 * spellings of premium, and anything unrecognized is free so an unknown
 * value can never unlock a paid tier.
 */
export function normalizeTier(raw: unknown, isPremium?: boolean | null): SubscriptionTier {
  const value = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (value === 'pro') return 'pro';
  if (value === 'premium' || value === 'arete' || value === 'scholar') return 'premium';
  return isPremium ? 'premium' : 'free';
}

// The signed in member's canonical tier, honouring the dev override the same
// way getIsPremium does (override true reads as premium, false as free).
export async function getSubscriptionTier(): Promise<SubscriptionTier> {
  const devOverride = getDevPremiumOverride();
  if (devOverride !== null) return devOverride ? 'premium' : 'free';
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 'free';
  const { data, error } = await supabase
    .from('profiles')
    .select('is_premium, tier')
    .eq('id', user.id)
    .single();
  if (error) {
    console.error('[getSubscriptionTier] profile read failed, treating as free:', error.message);
    return 'free';
  }
  return normalizeTier(data?.tier, data?.is_premium);
}

// ----------------------------------------------------------------
// CABINET CONVERSATIONS (new structured API)
// ----------------------------------------------------------------

export async function getConversations(userId: string): Promise<CabinetConversation[]> {
  const { data, error } = await supabase
    .from('cabinet_conversations')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('getConversations error:', error);
    return [];
  }
  return (data ?? []) as CabinetConversation[];
}

export async function getConversation(id: string): Promise<CabinetConversation | null> {
  const { data, error } = await supabase
    .from('cabinet_conversations')
    .select('*')
    .eq('id', id)
    .single();
  if (error) {
    console.error('getConversation error:', error);
    return null;
  }
  return data as CabinetConversation;
}

// One row per (user, set of counselors), like the mobile app's one row per
// counselor thread. This used to insert a fresh empty row on every open of the
// conversation page, which is one of the ways the table filled with copies of
// the same thread. Reuse the existing row for this exact set of slugs; insert
// only when there is none.
export async function createConversation(counselorSlugs: string[]): Promise<CabinetConversation> {
  const userId = await getUserId();
  if (!userId) throw new Error('Not authenticated');
  const slugs = [...counselorSlugs].sort();

  const { data: existing, error: lookupError } = await supabase
    .from('cabinet_conversations')
    .select('*')
    .eq('user_id', userId)
    .contains('counselor_slugs', slugs)
    .containedBy('counselor_slugs', slugs)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) return existing as CabinetConversation;

  const { data, error } = await supabase
    .from('cabinet_conversations')
    .insert({ user_id: userId, counselor_slugs: slugs, messages: [] })
    .select()
    .single();
  if (error) throw error;
  return data as CabinetConversation;
}

export async function appendMessage(conversationId: string, message: ConversationMessage): Promise<void> {
  // Fetch current messages, append, update
  const conversation = await getConversation(conversationId);
  if (!conversation) throw new Error('Conversation not found');
  const updatedMessages = [...conversation.messages, message];
  const { error } = await supabase
    .from('cabinet_conversations')
    .update({ messages: updatedMessages, updated_at: new Date().toISOString() })
    .eq('id', conversationId);
  if (error) throw error;
}

// ----------------------------------------------------------------
// BELIEFS
// ----------------------------------------------------------------

export async function getBeliefs(userId: string): Promise<Belief[]> {
  const { data, error } = await supabase
    .from('beliefs')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('getBeliefs error:', error);
    return [];
  }
  return (data ?? []) as Belief[];
}

export async function createBelief(content: string, category: string): Promise<Belief> {
  const userId = await getUserId();
  if (!userId) throw new Error('Not authenticated');
  const { data, error } = await supabase
    .from('beliefs')
    .insert({ user_id: userId, content, category, encoded: false })
    .select()
    .single();
  if (error) throw error;
  return data as Belief;
}

export async function updateBelief(id: string, updates: Partial<Belief>): Promise<Belief> {
  const { data, error } = await supabase
    .from('beliefs')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as Belief;
}

export async function deleteBelief(id: string): Promise<void> {
  const { error } = await supabase
    .from('beliefs')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

export async function encodeBelief(id: string): Promise<Belief> {
  return updateBelief(id, { encoded: true });
}

// ----------------------------------------------------------------
// PROFILE STREAK
// ----------------------------------------------------------------

/** Add n days to a YYYY-MM-DD string, returning YYYY-MM-DD (local). */
function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + n)
  return localDateStr(dt)
}

/**
 * The "Days of Discipline" streak breaks only after TWO consecutive
 * fully-missed days — days on which neither the morning nor the evening
 * routine was completed (a missing check-in row counts as fully missed).
 * A single off-day is forgiven, and any day with partial engagement
 * (e.g. morning only) keeps the chain alive.
 *
 * Examines every completed calendar day strictly after `lastDate` and
 * strictly before today; today is in progress and never counts against you.
 *
 * Keep in sync with the mobile twin in lib/db.ts.
 */
async function streakBrokenSince(userId: string, lastDate: string): Promise<boolean> {
  const todayStr = today()
  let cursor = addDays(lastDate, 1)
  if (cursor >= todayStr) return false // no fully-elapsed days in between

  const { data: rows } = await supabase
    .from('check_ins')
    .select('check_in_date, morning_done, evening_done')
    .eq('user_id', userId)
    .gt('check_in_date', lastDate)
    .lt('check_in_date', todayStr)

  const engaged = new Set<string>()
  for (const r of rows ?? []) {
    if (r.morning_done || r.evening_done) engaged.add(r.check_in_date as string)
  }

  let consecutiveMissed = 0
  while (cursor < todayStr) {
    if (engaged.has(cursor)) {
      consecutiveMissed = 0
    } else {
      consecutiveMissed += 1
      if (consecutiveMissed >= 2) return true
    }
    cursor = addDays(cursor, 1)
  }
  return false
}

/**
 * Called on page load. The streak resets to 0 only after two consecutive
 * fully-missed days (see streakBrokenSince) — a single off-day is forgiven.
 * Display/reset only: this never increments.
 */
export async function checkAndResetStreakIfMissed(): Promise<number> {
  const userId = await getUserId()
  if (!userId) return 0
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('streak, streak_last_incremented_date')
      .eq('id', userId)
      .single()
    if (error || !data) return 0

    const streak = data.streak ?? 0
    const lastDate: string | null = data.streak_last_incremented_date

    // Nothing to lose, or the streak was never started
    if (streak === 0 || !lastDate) return streak

    // Completed yesterday or today — definitely safe, skip the lookup
    if (lastDate >= yesterday()) return streak

    // Otherwise only break the streak on two consecutive fully-missed days
    if (await streakBrokenSince(userId, lastDate)) {
      await supabase
        .from('profiles')
        .update({ streak: 0 })
        .eq('id', userId)
      return 0
    }

    return streak
  } catch {
    return 0
  }
}

/**
 * Award today's streak day once BOTH routines are complete. Mirrors the
 * mobile app (lib/db.ts) so both platforms agree on what earns a day:
 * the increment happens at completion time, never on page load.
 */
export async function incrementStreak(): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const todayCheckin = await getTodayCheckin()

    // Both routines must be complete
    if (!todayCheckin?.morning_done || !todayCheckin?.evening_done) return

    const todayStr = today()
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('streak, streak_last_incremented_date')
      .eq('id', userId)
      .single()
    if (error) return

    // Already incremented today — bail out
    if (profile?.streak_last_incremented_date === todayStr) return

    // Streak continues as long as it wasn't broken (two consecutive
    // fully-missed days) since the last completed day; a single off-day is
    // forgiven. Otherwise it restarts at 1.
    const lastDate: string | null = profile?.streak_last_incremented_date ?? null
    const streakContinues = !!lastDate && !(await streakBrokenSince(userId, lastDate))
    const newStreak = streakContinues ? (profile.streak ?? 0) + 1 : 1

    // WHERE guard keeps two devices racing on the same day to one increment
    await supabase
      .from('profiles')
      .update({ streak: newStreak, streak_last_incremented_date: todayStr })
      .eq('id', userId)
      .or(`streak_last_incremented_date.is.null,streak_last_incremented_date.lt.${todayStr}`)
  } catch (e) {
    console.error('incrementStreak error:', e)
  }
}

// ----------------------------------------------------------------
// ROUTINE TEMPLATES
// ----------------------------------------------------------------

export type RoutineTemplate = {
  id: string
  user_id: string
  type: 'morning' | 'evening'
  title: string
  emoji: string | null
  sort_order: number
  created_at: string
}

export async function getRoutineTemplates(type: 'morning' | 'evening'): Promise<RoutineTemplate[]> {
  const userId = await getUserId()
  if (!userId) return []
  try {
    const { data, error } = await supabase
      .from('routine_templates')
      .select('*')
      .eq('user_id', userId)
      .eq('type', type)
      .order('sort_order', { ascending: true })
    if (error) { console.error('getRoutineTemplates error:', error); return [] }
    return data ?? []
  } catch (e) {
    console.error('getRoutineTemplates exception:', e)
    return []
  }
}

export async function addRoutineTemplate(
  type: 'morning' | 'evening',
  title: string,
  emoji?: string,
  sortOrder?: number
): Promise<RoutineTemplate | null> {
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('routine_templates')
      .insert({ user_id: userId, type, title, emoji: emoji ?? null, sort_order: sortOrder ?? 0 })
      .select()
      .single()
    if (error) { console.error('addRoutineTemplate error:', error); return null }
    return data
  } catch (e) {
    console.error('addRoutineTemplate exception:', e)
    return null
  }
}

export async function deleteRoutineTemplate(id: string): Promise<void> {
  const userId = await getUserId()
  if (!userId) return
  try {
    const { error } = await supabase
      .from('routine_templates')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
    if (error) console.error('deleteRoutineTemplate error:', error)
  } catch (e) {
    console.error('deleteRoutineTemplate exception:', e)
  }
}

// ----------------------------------------------------------------
// GOALS
// ----------------------------------------------------------------

export async function getGoals(userId: string): Promise<Goal[]> {
  const { data, error } = await supabase
    .from('goals')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) { console.error('getGoals error:', error); return [] }
  return data ?? []
}

export async function upsertGoal(goal: Partial<Goal> & { user_id: string }): Promise<Goal> {
  const { data, error } = await supabase
    .from('goals')
    .upsert(goal)
    .select()
    .single()
  if (error) throw error
  return data as Goal
}

export async function completeGoal(goalId: string): Promise<void> {
  const { error } = await supabase
    .from('goals')
    .update({ completed: true, completed_at: new Date().toISOString() })
    .eq('id', goalId)
  if (error) throw error
}

/**
 * Change a goal the reader already has: its words, date or category, or
 * whether it is done. Pass completed false to reopen a finished goal.
 */
export async function updateGoal(
  goalId: string,
  fields: {
    title?: string
    description?: string | null
    target_date?: string | null
    category?: string
    completed?: boolean
    completed_at?: string | null
  },
): Promise<Goal> {
  const { data, error } = await supabase
    .from('goals')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', goalId)
    .select()
    .single()
  if (error) throw error
  return data as Goal
}

export async function deleteGoal(goalId: string): Promise<void> {
  const { error } = await supabase
    .from('goals')
    .delete()
    .eq('id', goalId)
  if (error) throw error
}

// ----------------------------------------------------------------
// SCROLLS
// ----------------------------------------------------------------

export async function getScrolls(userId: string): Promise<Scroll[]> {
  const { data, error } = await supabase
    .from('scrolls')
    .select('*, scroll_reads (read_count, last_read_at)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) { console.error('getScrolls error:', error); return [] }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((row: any) => ({
    ...row,
    read_count: row.scroll_reads?.[0]?.read_count ?? 0,
    last_read_at: row.scroll_reads?.[0]?.last_read_at ?? null,
    scroll_reads: undefined,
  }))
}

// ----------------------------------------------------------------
// ONBOARDING / KNOW THYSELF
// ----------------------------------------------------------------

/** Returns true if the user has completed the Future Self onboarding. */
export async function getKnowThyselfComplete(): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('know_thyself_complete')
      .eq('id', userId)
      .single()
    if (error) return false
    return data?.know_thyself_complete ?? false
  } catch {
    return false
  }
}

export interface OnboardingProfile {
  identity?: string
  goals?: string
  obstacle?: string
  virtues?: string
  challenge_style?: string
  work_meaning?: string
  future_vision?: string
  future_years?: number
}

/**
 * Saves extracted onboarding profile fields to user_settings and marks
 * know_thyself_complete = true on profiles.
 */
export async function saveOnboardingProfile(profile: OnboardingProfile): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false

  // Map extract_profile fields → existing user_settings columns
  const settingsUpdate: Record<string, unknown> = {}
  if (profile.identity)       settingsUpdate.kt_identity = profile.identity
  if (profile.goals)          settingsUpdate.kt_goals = profile.goals
  if (profile.obstacle)       settingsUpdate.kt_weaknesses = profile.obstacle
  if (profile.virtues)        settingsUpdate.kt_strengths = profile.virtues
  if (profile.challenge_style) settingsUpdate.feedback_preference = profile.challenge_style
  if (profile.work_meaning)   settingsUpdate.kt_background = profile.work_meaning
  if (profile.future_vision)  settingsUpdate.future_self_description = profile.future_vision
  if (profile.future_years)   settingsUpdate.future_self_years = profile.future_years

  // Write to user_settings
  try {
    const { error } = await supabase
      .from('user_settings')
      .upsert(
        { ...settingsUpdate, user_id: userId, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      )
    if (error) console.error('saveOnboardingProfile user_settings error:', error)
  } catch (e) {
    console.error('saveOnboardingProfile user_settings exception:', e)
  }

  return markKnowThyselfComplete()
}

// The one definition of "Know Thyself complete" (decision D7, 2026-10-06):
// the three short step fields marked `completion` in the registry
// (lib/profileFields.ts) are filled: goals, where you consistently fall
// short, and what you do when things get hard. Any source counts: the form,
// an answer to a counselor, a confirmed or an inferred fact. A database
// trigger on user_profile_facts applies the same rule when the Cabinet fills
// a field, so the flag is set whichever way the third field arrives. The
// flag is never unset.
export function isKnowThyselfProfileComplete(
  s: Record<string, unknown> | null | undefined,
  facts: ProfileFact[] = [],
): boolean {
  return completionFieldsFilled(facts, (s as Record<string, unknown> | null) ?? null)
}

/**
 * Completes Know Thyself if the saved answers meet the rule above: sets
 * profiles.know_thyself_complete, stamps user_settings.kt_completed_at on the
 * first completion, and starts the user's first Scroll if they have none.
 * Returns whether the profile counts as complete. The home banner, the
 * Cabinet nudge and the Scrolls empty state all key on the flag this sets.
 */
export async function markKnowThyselfComplete(): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false

  let settings: UserSettings | null = null
  try {
    const { data } = await supabase
      .from('user_settings')
      .select('user_name, kt_goals, kt_weaknesses, kt_patterns')
      .eq('user_id', userId)
      .maybeSingle()
    settings = (data as UserSettings | null) ?? null
  } catch (e) {
    console.error('markKnowThyselfComplete read exception:', e)
  }
  const facts = await getProfileFacts()
  if (!isKnowThyselfProfileComplete(settings as unknown as Record<string, unknown> | null, facts)) return false

  try {
    const { error } = await supabase
      .from('profiles')
      .update({ know_thyself_complete: true, updated_at: new Date().toISOString() })
      .eq('id', userId)
    if (error) console.error('markKnowThyselfComplete error:', error)
  } catch (e) {
    console.error('markKnowThyselfComplete exception:', e)
  }
  // First completion only: stamp when it happened (retention plan R0). Kept
  // apart from the flag so a failure here can never block it.
  try {
    const { error } = await supabase
      .from('user_settings')
      .update({ kt_completed_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('kt_completed_at', null)
    if (error) console.warn('markKnowThyselfComplete kt_completed_at:', error.message)
  } catch { /* best effort */ }

  // The first Scroll is the payoff for completing the profile. Fire and
  // forget: the caller's navigation never waits on a model call.
  void ensureFirstScroll(userId, settings?.user_name ?? null, settings?.kt_goals ?? '')
  return true
}

async function ensureFirstScroll(userId: string, userName: string | null, goalsText: string): Promise<void> {
  try {
    const { count, error } = await supabase
      .from('scrolls')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
    if (error || (count ?? 0) > 0) return
    await triggerScrollGeneration(userId, userName, goalsText)
  } catch (e) {
    console.warn('ensureFirstScroll failed:', e)
  }
}

// One generation at a time per page session, so a re-render or a second
// visit while the first Scroll is still being written does not start another.
let firstScrollInFlight: Promise<boolean> | null = null

/**
 * Retention plan R16. The flag can be set with no client there to start the
 * first Scroll: the user_profile_facts trigger sets it when the Cabinet fills
 * the fifth field, and the R16 backfill sets it in SQL. The Scrolls page calls
 * this when the flag is set and the user has no Scroll. Resolves true once a
 * generation has run (the caller then reloads the list).
 */
export function startFirstScrollIfMissing(): Promise<boolean> {
  if (firstScrollInFlight) return firstScrollInFlight
  firstScrollInFlight = (async () => {
    const userId = await getUserId()
    if (!userId) return false
    try {
      const { data } = await supabase
        .from('user_settings')
        .select('user_name, kt_goals')
        .eq('user_id', userId)
        .maybeSingle()
      const goals = (data as { kt_goals?: string | null } | null)?.kt_goals ?? ''
      if (!goals.trim()) return false
      await ensureFirstScroll(userId, (data as { user_name?: string | null } | null)?.user_name ?? null, goals)
      return true
    } catch (e) {
      console.warn('startFirstScrollIfMissing failed:', e)
      return false
    }
  })().finally(() => { firstScrollInFlight = null })
  return firstScrollInFlight
}
