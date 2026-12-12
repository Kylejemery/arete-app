import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

// A member's "I've read this" ticks on a lesson's or a seminar unit's
// readings, kept in reading_checkoffs, the table the Academy site's course
// briefing (academy/web/src/components/PreSeminarBriefing.tsx) already writes.
// A reading is known by the same "<source> || <passage>" key the site uses, so
// a tick made on the phone shows on the web and the other way round, and a
// reworded reading starts unticked.

export const readingKey = (source: string, passage: string | null | undefined) => `${source} || ${passage ?? ''}`;

/** A seminar reading's key: "<author>, <work> || <locator>". */
export const seminarReadingKey = (r: { author: string; work: string; locator: string | null | undefined }) =>
  readingKey(`${r.author}, ${r.work}`, r.locator);

export function useReadingCheckoffs(courseId: string | undefined, sessionId: number) {
  // Ticks are held with the lesson they were read for, so moving to another
  // lesson shows none until its own have loaded.
  const scope = `${courseId ?? ''}#${sessionId}`;
  const [held, setHeld] = useState<{ scope: string; keys: Set<string> }>({ scope: '', keys: new Set() });
  const done = useMemo(() => (held.scope === scope ? held.keys : new Set<string>()), [held, scope]);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!courseId || !Number.isInteger(sessionId)) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      setUserId(user.id);
      const { data } = await supabase
        .from('reading_checkoffs')
        .select('reading_key')
        .eq('user_id', user.id)
        .eq('course_id', courseId)
        .eq('session_id', sessionId)
        .eq('done', true);
      if (!cancelled) setHeld({ scope: `${courseId}#${sessionId}`, keys: new Set((data ?? []).map(r => r.reading_key as string)) });
    })();
    return () => { cancelled = true; };
  }, [courseId, sessionId]);

  // Optimistic: the tick shows at once and is taken back if the write fails.
  const toggle = useCallback(async (key: string) => {
    if (!userId || !courseId) return;
    const next = !done.has(key);
    const apply = (on: boolean) => setHeld(prev => {
      const s = new Set(prev.scope === scope ? prev.keys : []);
      if (on) s.add(key); else s.delete(key);
      return { scope, keys: s };
    });
    apply(next);
    const { error } = await supabase
      .from('reading_checkoffs')
      .upsert(
        { user_id: userId, course_id: courseId, session_id: sessionId, reading_key: key, done: next, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,course_id,session_id,reading_key' },
      );
    if (error) apply(!next);
  }, [userId, done, courseId, sessionId, scope]);

  return { done, toggle, ready: userId !== null };
}
