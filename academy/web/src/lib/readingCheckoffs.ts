'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

// A reading's identity for check-offs: the same "<source> || <passage>" key
// reading-links.ts uses, so a reworded row starts unchecked.
export const readingKey = (r: { source: string; passage: string }) => `${r.source} || ${r.passage}`;

// A seminar reading's key, in the same shape: "<author>, <work> || <locator>".
// The phone app (hooks/useReadingCheckoffs.ts) builds the same keys.
export const seminarReadingKey = (r: { author: string; work: string; locator: string | null }) =>
  readingKey({ source: `${r.author}, ${r.work}`, passage: r.locator ?? '' });

// The student's check-offs for one session's Required Reading
// (reading_checkoffs). Toggling is optimistic; a failed write reverts it.
export function useReadingCheckoffs(courseId: string, session: number) {
  // Ticks are held with the session they were read for, so moving to another
  // session shows none until its own have loaded.
  const scope = `${courseId}#${session}`;
  const [held, setHeld] = useState<{ scope: string; keys: Set<string> }>({ scope: '', keys: new Set() });
  const done = useMemo(() => (held.scope === scope ? held.keys : new Set<string>()), [held, scope]);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      setUserId(user.id);
      const { data } = await supabase
        .from('reading_checkoffs')
        .select('reading_key')
        .eq('user_id', user.id)
        .eq('course_id', courseId)
        .eq('session_id', session)
        .eq('done', true);
      if (!cancelled) setHeld({ scope: `${courseId}#${session}`, keys: new Set((data ?? []).map(r => r.reading_key as string)) });
    })();
    return () => { cancelled = true; };
  }, [courseId, session]);

  const toggle = useCallback(async (key: string) => {
    if (!userId) return;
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
        { user_id: userId, course_id: courseId, session_id: session, reading_key: key, done: next, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,course_id,session_id,reading_key' },
      );
    if (error) apply(!next);
  }, [userId, done, courseId, session, scope]);

  return { done, toggle, ready: userId !== null };
}
