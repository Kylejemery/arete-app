export interface Task {
  id: string;
  title: string;
  done: boolean;
}

export interface Book {
  title: string;
  author: string;
  currentPage?: number;
  dateFinished?: string;
}

export interface ReadingSession {
  bookTitle: string;
  pagesRead: number;
  duration: number;
  dateFormatted: string;
  date?: string;
}

export interface ThreadMessage {
  role: 'user' | 'cabinet';
  content: string;
  timestamp: number;
}

export interface UserSettings {
  id: string;
  user_id: string;
  user_name: string | null;
  user_goals: string | null;
  kt_background: string | null;
  kt_identity: string | null;
  kt_goals: string | null;
  kt_strengths: string | null;
  kt_weaknesses: string | null;
  kt_patterns: string | null;
  kt_major_events: string | null;
  future_self_years: number;
  future_self_description: string | null;
  cabinet_members: string[];
  counselor_models?: Record<string, string> | null;
  morning_tasks: Task[];
  evening_tasks: Task[];
  // Stamped by the server on authenticated requests (retention plan R0).
  last_active_at?: string | null;
  // Set by markKnowThyselfComplete (retention plan R0/R3).
  kt_completed_at?: string | null;
  // "What your Cabinet now sees" (retention plan R6), written by /api/kt-reflection.
  kt_reflection?: string | null;
  kt_reflection_at?: string | null;
  kt_reflection_counselor?: string | null;
  feedback_preference?: string | null;
  // Know Thyself fields the Cabinet can learn (activation plan, Part 3).
  app_usage_intent?: string | null;
  kt_life_situation?: string | null;
  kt_off_limits?: string | null;
  kt_facts_seen_at?: string | null;
  // Run B, Part B4: optional; they/them/their when unset.
  pronouns?: 'he/him' | 'she/her' | 'they/them' | 'prefer_not_to_say' | null;
  created_at?: string;
  updated_at?: string;
}

export interface DailyCheckin {
  id: string;
  user_id: string;
  date: string;
  morning_done: boolean;
  morning_tasks: Task[] | null;
  evening_done: boolean;
  evening_tasks: Task[] | null;
  stoic_answer: string | null;
  streak: number;
  reading_streak: number;
  cabinet_morning_response: string | null;
  cabinet_evening_response: string | null;
  /** The one sentence the member commits to for the day (morning screen). */
  intention?: string | null;
  // The Yesterday card (retention plan R8): a counselor's one line follow-up.
  followup_line?: string | null;
  followup_counselor?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface JournalEntry {
  id: string;
  user_id: string;
  type: 'reflection' | 'quote' | 'idea' | 'belief';
  content: string;
  book_title?: string;
  author?: string;
  source?: string;
  raw_input?: string;
  dialogue_history?: { role: 'user' | 'cabinet'; content: string; timestamp: number }[];
  encoded_belief?: string;
  refined_statement?: string;
  virtue_check?: { passed: boolean; concern: string | null; virtue: string | null } | null;
  belief_stage?: 1 | 2 | 3 | 'encoded';
  topic?: string;
  created_at: string;
  updated_at: string;
}

export interface CabinetThread {
  id: string;
  user_id: string;
  thread_id: string;
  messages: ThreadMessage[];
  last_updated: string;
}

export interface ReadingData {
  id: string;
  user_id: string;
  current_books: Book[];
  books_read: Book[];
  reading_sessions: ReadingSession[];
  today_reading_seconds: number;
  today_reading_date: string | null;
  // Daily target for Focus ({ unit: 'pages' | 'minutes', amount }), or null.
  // Read it through readReadingTarget in readingTarget.ts.
  reading_target?: { unit: string; amount: number } | null;
  created_at?: string;
  updated_at?: string;
}

export interface CalendarDay {
  morning: boolean;
  evening: boolean;
}

export interface Counselor {
  slug: string;
  name: string;
  category: 'stoics' | 'warriors' | 'athletes' | 'builders' | 'writers' | 'spiritual';
  dates: string | null;
  description: string;
  bio: string;
  philosophy: string;
  communication_style: string;
  challenge_level: 'direct' | 'firm' | 'gentle';
  quotes: string[];
  is_default: boolean;
  sort_order: number;
  created_at: string;
}

export interface CabinetConversation {
  id: string;
  user_id: string;
  counselor_slugs: string[];
  messages: ConversationMessage[];
  created_at: string;
  updated_at: string;
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface Belief {
  id: string;
  user_id: string;
  content: string;
  category: string;
  encoded: boolean;
  created_at: string;
  updated_at: string;
}

export interface Goal {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  target_date?: string;
  completed: boolean;
  completed_at?: string;
  source: 'onboarding' | 'user' | 'cabinet';
  category?: string;
  created_at: string;
  updated_at: string;
}

export interface Scroll {
  id: string;
  user_id: string;
  title: string;
  body: string;
  counselor: 'marcus' | 'epictetus' | 'seneca';
  goal_source: string | null;
  request_type: 'auto' | 'requested';
  created_at: string;
  read_count?: number;
  last_read_at?: string | null;
}
