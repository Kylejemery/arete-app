'use client';

// The web classroom's side of a seminar dialogue the member keeps their place
// in and can reply to (lib/seminar-tutor.ts has the shared shapes; the phone
// keeps the same rows from hooks/useSeminarDialogue.ts).
//
// Places are the member's own rows in seminar_dialogue_places, read and
// written straight from the browser under row-level security. Replies go
// through the Academy's replies route, which also asks the Tutor.

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { DialoguePlace, DialogueReply } from '@/lib/seminar-tutor';

interface PlaceRow {
  unit_number: number;
  last_turn: number;
  furthest_turn: number;
  turn_count: number;
  transcript_version: number | null;
}

const toPlace = (r: PlaceRow): DialoguePlace => ({
  unitNumber: r.unit_number,
  lastTurn: r.last_turn,
  furthestTurn: r.furthest_turn,
  turnCount: r.turn_count,
  transcriptVersion: r.transcript_version,
});

/** The member's place in every unit of a seminar, and a way to save one. */
export function useDialoguePlaces(courseId: string) {
  const [places, setPlaces] = useState<Record<number, DialoguePlace>>({});
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      setUserId(user.id);
      const { data } = await supabase
        .from('seminar_dialogue_places')
        .select('unit_number, last_turn, furthest_turn, turn_count, transcript_version')
        .eq('user_id', user.id)
        .eq('course_id', courseId);
      if (!cancelled) setPlaces(Object.fromEntries((data as PlaceRow[] ?? []).map(r => [r.unit_number, toPlace(r)])));
    })();
    return () => { cancelled = true; };
  }, [courseId]);

  const save = useCallback(async (place: DialoguePlace) => {
    setPlaces(prev => ({ ...prev, [place.unitNumber]: place }));
    if (!userId) return;
    const { error } = await supabase.from('seminar_dialogue_places').upsert(
      {
        user_id: userId,
        course_id: courseId,
        unit_number: place.unitNumber,
        last_turn: place.lastTurn,
        furthest_turn: place.furthestTurn,
        turn_count: place.turnCount,
        transcript_version: place.transcriptVersion,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,course_id,unit_number' },
    );
    if (error) console.error('[seminar place]', error.message);
  }, [courseId, userId]);

  return { places, save };
}

type RepliesResult = { ok: boolean; data: { replies?: DialogueReply[]; reply?: DialogueReply; error?: string } };

async function repliesFetch(courseId: string, unit: number, init?: { method: 'POST' | 'DELETE'; body?: unknown; query?: string }): Promise<RepliesResult> {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`/api/app/academy/seminars/${encodeURIComponent(courseId)}/units/${unit}/replies${init?.query ?? ''}`, {
    method: init?.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${session?.access_token ?? ''}`,
      ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data } as RepliesResult;
}

/**
 * The member's replies in one unit's dialogue. `send` saves a reply and waits
 * for the Tutor; `retry` asks again for a reply the Tutor did not answer.
 */
export function useDialogueReplies(courseId: string, unit: number) {
  const [replies, setReplies] = useState<DialogueReply[]>([]);
  const [waiting, setWaiting] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    setReplies([]);
    repliesFetch(courseId, unit).then(r => { if (!cancelled && r.ok) setReplies(r.data.replies ?? []); });
    return () => { cancelled = true; };
  }, [courseId, unit]);

  const settle = (key: string, r: RepliesResult, tempId?: string) => {
    const reply = r.data.reply;
    if (reply) {
      setReplies(prev => {
        const rest = prev.filter(x => x.id !== reply.id && x.id !== tempId);
        return [...rest, reply].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      });
    } else if (tempId) {
      setReplies(prev => prev.filter(x => x.id !== tempId));
    }
    setWaiting(prev => { const s = new Set(prev); s.delete(key); if (tempId) s.delete(tempId); return s; });
    setErrors(prev => {
      const next = { ...prev };
      delete next[key];
      if (tempId) delete next[tempId];
      if (!r.ok) next[reply?.id ?? key] = r.data.error ?? 'The tutor could not answer just now.';
      return next;
    });
  };

  /** Returns an error to show when nothing was saved, so the box keeps the words; null once saved. */
  const send = useCallback(async (afterTurn: number, body: string): Promise<string | null> => {
    const tempId = `pending-${Date.now()}`;
    setReplies(prev => [...prev, { id: tempId, afterTurn, body, tutorReply: null, createdAt: new Date().toISOString() }]);
    setWaiting(prev => new Set(prev).add(tempId));
    const r = await repliesFetch(courseId, unit, { method: 'POST', body: { afterTurn, body } })
      .catch((): RepliesResult => ({ ok: false, data: { error: 'The Academy could not be reached.' } }));
    settle(tempId, r, tempId);
    return r.data.reply ? null : (r.data.error ?? 'Your reply could not be sent.');
  }, [courseId, unit]);

  const retry = useCallback(async (id: string) => {
    setWaiting(prev => new Set(prev).add(id));
    const r = await repliesFetch(courseId, unit, { method: 'POST', body: { retryId: id } })
      .catch((): RepliesResult => ({ ok: false, data: { error: 'The Academy could not be reached.' } }));
    settle(id, r);
  }, [courseId, unit]);

  const remove = useCallback(async (id: string) => {
    const r = await repliesFetch(courseId, unit, { method: 'DELETE', query: `?id=${encodeURIComponent(id)}` });
    if (r.ok) setReplies(prev => prev.filter(x => x.id !== id));
  }, [courseId, unit]);

  return { replies, waiting, errors, send, retry, remove };
}
