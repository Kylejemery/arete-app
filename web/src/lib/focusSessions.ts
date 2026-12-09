import { supabase } from '@/lib/supabase'
import { cleanSubject, type FocusSessionRow } from '@/lib/focusLog'

// Saved Focus work blocks (table focus_sessions). The pure log logic lives
// in focusLog.ts; this file only reads and writes rows. The phone twin is
// lib/focusSessions.ts.

/** Blocks shorter than this are not logged: usually a start tapped by mistake. */
export const MIN_LOGGED_SECONDS = 60

const COLUMNS = 'id, subject, started_at, ended_at, duration_seconds, planned_seconds, source'

async function getUserId(): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    return user?.id ?? null
  } catch {
    return null
  }
}

/** The newest sessions, up to a limit. Empty when signed out or on error. */
export async function getFocusSessions(limit = 500): Promise<FocusSessionRow[]> {
  const userId = await getUserId()
  if (!userId) return []
  try {
    const { data, error } = await supabase
      .from('focus_sessions')
      .select(COLUMNS)
      .eq('user_id', userId)
      .order('ended_at', { ascending: false })
      .limit(limit)
    if (error) {
      console.error('getFocusSessions error:', error)
      return []
    }
    return (data ?? []) as FocusSessionRow[]
  } catch (e) {
    console.error('getFocusSessions exception:', e)
    return []
  }
}

/** Saves one finished block. Returns the saved row, or null when it was too short or failed. */
export async function addFocusSession(args: {
  subject: string
  startedAt: Date
  endedAt: Date
  durationSeconds: number
  plannedSeconds?: number | null
  source: 'phone' | 'web'
}): Promise<FocusSessionRow | null> {
  const subject = cleanSubject(args.subject)
  const duration = Math.round(args.durationSeconds)
  if (!subject || !(duration >= MIN_LOGGED_SECONDS)) return null
  const userId = await getUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('focus_sessions')
      .insert({
        user_id: userId,
        subject,
        started_at: args.startedAt.toISOString(),
        ended_at: args.endedAt.toISOString(),
        duration_seconds: Math.min(duration, 86400),
        planned_seconds: args.plannedSeconds != null ? Math.min(Math.round(args.plannedSeconds), 86400) : null,
        source: args.source,
      })
      .select(COLUMNS)
      .single()
    if (error) {
      console.error('addFocusSession error:', error)
      return null
    }
    return data as FocusSessionRow
  } catch (e) {
    console.error('addFocusSession exception:', e)
    return null
  }
}

/** Changes a block's subject or length. Returns the updated row, or null on error. */
export async function updateFocusSession(
  id: string,
  changes: { subject?: string; durationSeconds?: number },
): Promise<FocusSessionRow | null> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (changes.subject !== undefined) {
    const subject = cleanSubject(changes.subject)
    if (!subject) return null
    patch.subject = subject
  }
  if (changes.durationSeconds !== undefined) {
    const d = Math.round(changes.durationSeconds)
    if (!(d >= 0 && d <= 86400)) return null
    patch.duration_seconds = d
  }
  try {
    const { data, error } = await supabase
      .from('focus_sessions')
      .update(patch)
      .eq('id', id)
      .select(COLUMNS)
      .single()
    if (error) {
      console.error('updateFocusSession error:', error)
      return null
    }
    return data as FocusSessionRow
  } catch (e) {
    console.error('updateFocusSession exception:', e)
    return null
  }
}

export async function deleteFocusSession(id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('focus_sessions').delete().eq('id', id)
    if (error) {
      console.error('deleteFocusSession error:', error)
      return false
    }
    return true
  } catch (e) {
    console.error('deleteFocusSession exception:', e)
    return false
  }
}
