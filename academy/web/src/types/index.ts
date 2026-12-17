export interface Task {
  id: string;
  title: string;
  done: boolean;
}

export interface DailyCheckin {
  id: string;
  user_id: string;
  check_in_date: string;
  morning_done: boolean;
  morning_tasks: Task[] | null;
  evening_done: boolean;
  evening_tasks: Task[] | null;
  cabinet_morning_response: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface RoutineTemplate {
  id: string;
  user_id: string;
  type: 'morning' | 'evening';
  title: string;
  emoji: string | null;
  sort_order: number;
  created_at: string;
}

export type Tier = 'auditor' | 'scholar' | 'fellow';

export type AgentId =
  | 'socratic-proctor'
  | 'archivist'
  | 'examiner'
  | 'dialectician'
  | 'chronologist';

export interface Agent {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  minTier: Tier;
  emoji: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  description: string;
  term: string;
  assignedTexts: AssignedText[];
}

export interface AssignedText {
  title: string;
  author: string;
  sourceSlug: string;
  excerpt?: string;
}

export interface Enrollment {
  id: string;
  user_id: string;
  program_id: string;
  current_course: string;
  tier: Tier;
  enrolled_at: string;
}

export interface SeminarSession {
  id: string;
  user_id: string;
  course_id: string;
  agent_id: AgentId;
  // Course session number the thread belongs to (null on legacy rows created
  // before threads were session-scoped).
  session_number?: number | null;
  messages: SeminarMessage[];
  created_at: string;
  updated_at: string;
}

export interface SeminarMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  /**
   * Set on a Socratic Proctor reply that asked about one objective: a rung
   * of the stuck student ladder, the new case after heavy help, or the
   * direct question after an assessment (lib/proctor-ladder.ts).
   */
  ladder?: { objective: string; rung?: number; recheck?: true; target?: true };
  /**
   * Set on the Proctor's opening message when it asked a spaced review
   * question on an objective from an earlier session (lib/spaced-review.ts).
   */
  review?: { objective: string };
  /** Set on a Proctor reply that was part of a teach back (lib/proctor-methods.ts). */
  teachBack?: { objective: string; step: number };
  /** Set on the Proctor message that asked how the last session's practice went (lib/proctor-methods.ts). */
  practice?: { session: number };
}

export interface Paper {
  id: string;
  user_id: string;
  course_id: string;
  title: string | null;
  content: string | null;
  feedback: PaperFeedback;
  status: 'draft' | 'submitted' | 'reviewed';
  created_at: string;
  updated_at: string;
}

export interface PaperFeedback {
  grade?: string;
  summary?: string;
  strengths?: string[];
  weaknesses?: string[];
  socratic_questions?: string[];
}

export interface LibraryChunk {
  id: string;
  source_title: string;
  author: string;
  content: string;
  similarity?: number;
}
