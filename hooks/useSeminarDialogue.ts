import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getSeminarReplies, removeSeminarReply, sendSeminarReply, type SeminarDialogueReply } from '@/lib/academyNative';

// A member's place in each seminar unit's dialogue, and their replies to it,
// on the phone. The same rows the web classroom keeps
// (academy/web/src/lib/seminarDialogue.ts and lib/seminar-tutor.ts there), so
// a place reached on one shows on the other.
//
// seminar_dialogue_places: last_turn is the number (n) of the line the member
// was reading; furthest_turn is how many lines in they have reached (1 is the
// first line), which over turn_count gives how far through they are.

export interface DialoguePlace {
    unitNumber: number;
    lastTurn: number;
    furthestTurn: number;
    turnCount: number;
    transcriptVersion: number | null;
}

interface PlaceRow { unit_number: number; last_turn: number; furthest_turn: number; turn_count: number; transcript_version: number | null }

const toPlace = (r: PlaceRow): DialoguePlace => ({
    unitNumber: r.unit_number,
    lastTurn: r.last_turn,
    furthestTurn: r.furthest_turn,
    turnCount: r.turn_count,
    transcriptVersion: r.transcript_version,
});

/** How far through the dialogue, 0 to 100. */
export function placePercent(place: Pick<DialoguePlace, 'furthestTurn' | 'turnCount'>): number {
    if (place.turnCount <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((place.furthestTurn / place.turnCount) * 100)));
}

/** "Seminar 40% read", "Seminar read", or nothing before the reader starts. */
export function placeLabel(place: Pick<DialoguePlace, 'furthestTurn' | 'turnCount'> | undefined): string | null {
    if (!place) return null;
    const pct = placePercent(place);
    if (pct >= 100) return 'Seminar read';
    if (pct <= 0) return null;
    return `Seminar ${pct}% read`;
}

/**
 * The place to save when the reader is at the line at position `current`
 * (0-based) and has seen down to `reached`. The furthest point never goes
 * back, unless the dialogue changed version.
 */
export function nextPlace(
    prev: Pick<DialoguePlace, 'furthestTurn' | 'transcriptVersion'> | null | undefined,
    turnNumbers: number[],
    current: number,
    reached: number,
    version: number | null,
): Omit<DialoguePlace, 'unitNumber'> | null {
    const count = turnNumbers.length;
    if (!count || current < 0 || current >= count) return null;
    const sameVersion = !!prev && (prev.transcriptVersion ?? null) === (version ?? null);
    const seen = Math.min(count, Math.max(current, reached) + 1);
    const furthest = Math.max(seen, sameVersion ? Math.min(prev!.furthestTurn, count) : 0);
    return { lastTurn: turnNumbers[current], furthestTurn: furthest, turnCount: count, transcriptVersion: version };
}

/** The member's place in every unit of a seminar, and a way to save one. */
export function useDialoguePlaces(courseId: string | undefined) {
    const [places, setPlaces] = useState<Record<number, DialoguePlace>>({});
    const [userId, setUserId] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!courseId) return;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        setUserId(user.id);
        const { data } = await supabase
            .from('seminar_dialogue_places')
            .select('unit_number, last_turn, furthest_turn, turn_count, transcript_version')
            .eq('user_id', user.id)
            .eq('course_id', courseId);
        setPlaces(Object.fromEntries(((data as PlaceRow[] | null) ?? []).map(r => [r.unit_number, toPlace(r)])));
    }, [courseId]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (!courseId) return;
            const { data: { user } } = await supabase.auth.getUser();
            if (!user || cancelled) return;
            setUserId(user.id);
            const { data } = await supabase
                .from('seminar_dialogue_places')
                .select('unit_number, last_turn, furthest_turn, turn_count, transcript_version')
                .eq('user_id', user.id)
                .eq('course_id', courseId);
            if (!cancelled) setPlaces(Object.fromEntries(((data as PlaceRow[] | null) ?? []).map(r => [r.unit_number, toPlace(r)])));
        })();
        return () => { cancelled = true; };
    }, [courseId]);

    const save = useCallback(async (place: DialoguePlace) => {
        setPlaces(prev => ({ ...prev, [place.unitNumber]: place }));
        if (!userId || !courseId) return;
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
        if (error) console.warn('[seminar place]', error.message);
    }, [courseId, userId]);

    return { places, save, reload: load };
}

/** The member's replies in one unit's dialogue, with the Tutor's answers. */
export function useDialogueReplies(courseId: string | undefined, unit: number) {
    const [replies, setReplies] = useState<SeminarDialogueReply[]>([]);
    const [waiting, setWaiting] = useState<Set<string>>(new Set());
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        let cancelled = false;
        if (!courseId || !Number.isInteger(unit)) return;
        getSeminarReplies(courseId, unit)
            .then(r => { if (!cancelled) setReplies(r); })
            .catch(() => { if (!cancelled) setReplies([]); });
        return () => { cancelled = true; };
    }, [courseId, unit]);

    const settle = useCallback((key: string, result: { reply: SeminarDialogueReply | null; error: string | null }, tempId?: string) => {
        const { reply, error } = result;
        setReplies(prev => {
            const rest = prev.filter(x => x.id !== tempId && x.id !== reply?.id);
            return reply ? [...rest, reply].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : rest;
        });
        setWaiting(prev => { const s = new Set(prev); s.delete(key); return s; });
        setErrors(prev => {
            const next = { ...prev };
            delete next[key];
            if (error && reply) next[reply.id] = error;
            return next;
        });
    }, []);

    /** Returns an error to show when nothing was saved, so the box keeps the words; null once saved. */
    const send = useCallback(async (afterTurn: number, body: string): Promise<string | null> => {
        if (!courseId) return 'No seminar.';
        const tempId = `pending-${Date.now()}`;
        setReplies(prev => [...prev, { id: tempId, afterTurn, body, tutorReply: null, createdAt: new Date().toISOString() }]);
        setWaiting(prev => new Set(prev).add(tempId));
        const result = await sendSeminarReply(courseId, unit, { afterTurn, body });
        settle(tempId, result, tempId);
        return result.reply ? null : (result.error ?? 'Your reply could not be sent.');
    }, [courseId, unit, settle]);

    const retry = useCallback(async (id: string) => {
        if (!courseId) return;
        setWaiting(prev => new Set(prev).add(id));
        settle(id, await sendSeminarReply(courseId, unit, { retryId: id }));
    }, [courseId, unit, settle]);

    const remove = useCallback(async (id: string) => {
        if (!courseId) return;
        try {
            await removeSeminarReply(courseId, unit, id);
            setReplies(prev => prev.filter(x => x.id !== id));
        } catch { /* left in place; the member can try again */ }
    }, [courseId, unit]);

    return { replies, waiting, errors, send, retry, remove };
}
