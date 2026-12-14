import { appCaller, appError, type AppCaller } from '@/lib/app-academy-auth';
import { SEMINAR_BACKEND } from '@/lib/app-proctor';
import { bearerOf, isSeminarCourse, seminarErrorResponse, seminarUnit, type SeminarUnitView } from '@/lib/app-seminar';
import {
  REPLY_MAX,
  anchorOf,
  toDialogueReply,
  tutorMessages,
  tutorSystemPrompt,
  type DialogueReply,
  type DialogueReplyRow,
} from '@/lib/seminar-tutor';

// /api/app/academy/seminars/<courseId>/units/<n>/replies — the member's
// replies to lines of a unit's seminar dialogue, and the Tutor's answers.
// Used by the phone and by the web classroom alike, with the member's bearer
// token (lib/app-academy-auth.ts); rows are read and written as the member,
// under row-level security (seminar_dialogue_replies).
//
//   GET     the member's replies in this unit, oldest first.
//   POST    { afterTurn, body } saves a reply under that line, then asks the
//           Tutor (lib/seminar-tutor.ts) on the Proctor's model route and saves
//           the answer. { retryId } asks again for a saved reply whose answer
//           did not come. If the Tutor cannot answer, the reply stays saved
//           and comes back with tutorReply null and an error to show.
//   DELETE  ?id=<reply id> removes one of the member's replies.

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const COLUMNS = 'id, after_turn, body, tutor_reply, created_at';

type Params = { params: Promise<{ courseId: string; unit: string }> };

async function unitOf(request: Request, { params }: Params): Promise<{ caller: AppCaller; courseId: string; n: number } | Response> {
  const caller = await appCaller(request);
  const { courseId, unit } = await params;
  const n = Number(unit);
  if (!isSeminarCourse(courseId) || !Number.isInteger(n) || n < 1) {
    return Response.json({ error: 'No such unit.' }, { status: 404 });
  }
  return { caller, courseId, n };
}

async function repliesIn(caller: AppCaller, courseId: string, n: number): Promise<DialogueReply[]> {
  const { data, error } = await caller.db
    .from('seminar_dialogue_replies')
    .select(COLUMNS)
    .eq('user_id', caller.userId)
    .eq('course_id', courseId)
    .eq('unit_number', n)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data as DialogueReplyRow[] ?? []).map(toDialogueReply);
}

export async function GET(request: Request, ctx: Params) {
  try {
    const r = await unitOf(request, ctx);
    if (r instanceof Response) return r;
    return Response.json({ replies: await repliesIn(r.caller, r.courseId, r.n) }, { headers: NO_STORE });
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}

/** One answer from the Tutor, or null when none came. */
async function askTutor(caller: AppCaller, view: SeminarUnitView, afterTurn: number, earlier: DialogueReply[], body: string): Promise<string | null> {
  if (!SEMINAR_BACKEND) return null;
  try {
    const res = await fetch(`${SEMINAR_BACKEND}/api/academy/seminar`, {
      method: 'POST',
      // The model route answers signed-in members only and counts the turn
      // against the member's daily Academy allowance (server/lib/academy-guard.js).
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${caller.token}` },
      body: JSON.stringify({
        courseId: view.course.id,
        agentId: 'seminar-tutor',
        systemPrompt: tutorSystemPrompt(view.course, view.unit, view.detail, afterTurn),
        userId: caller.userId,
        sessionNumber: view.unit.unit_number,
        messages: tutorMessages(earlier, body),
      }),
    });
    const data = await res.json().catch(() => ({}));
    const text = res.ok ? (data.content?.[0]?.text ?? data.response) : undefined;
    return typeof text === 'string' && text.trim() ? text.trim() : null;
  } catch (e) {
    console.error('[api/app/academy/replies] tutor', e);
    return null;
  }
}

async function answer(caller: AppCaller, view: SeminarUnitView, reply: DialogueReply, all: DialogueReply[]): Promise<Response> {
  const earlier = all.filter(x => x.afterTurn === reply.afterTurn && x.id !== reply.id && x.createdAt <= reply.createdAt);
  const text = await askTutor(caller, view, reply.afterTurn, earlier, reply.body);
  if (!text) {
    return Response.json(
      { reply, error: 'The tutor could not answer just now. Your reply is saved; ask again in a moment.' },
      { status: 502, headers: NO_STORE },
    );
  }
  const { data, error } = await caller.db
    .from('seminar_dialogue_replies')
    .update({ tutor_reply: text, tutor_replied_at: new Date().toISOString() })
    .eq('id', reply.id)
    .eq('user_id', caller.userId)
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return Response.json({ reply: toDialogueReply(data as DialogueReplyRow) }, { headers: NO_STORE });
}

export async function POST(request: Request, ctx: Params) {
  try {
    const r = await unitOf(request, ctx);
    if (r instanceof Response) return r;
    const { caller, courseId, n } = r;
    const body = await request.json().catch(() => null) as { afterTurn?: unknown; body?: unknown; retryId?: unknown } | null;
    if (!body) return Response.json({ error: 'Write a reply to send.' }, { status: 400 });

    // The unit as the classroom opens it: the seminar server decides whether
    // this member may see it (published, within their standing).
    const view = await seminarUnit(bearerOf(request), courseId, n);
    const transcript = view.detail.transcript;
    if (!transcript) return Response.json({ error: 'This unit has no seminar dialogue yet.' }, { status: 404 });
    const all = await repliesIn(caller, courseId, n);

    if (typeof body.retryId === 'string') {
      const saved = all.find(x => x.id === body.retryId);
      if (!saved) return Response.json({ error: 'That reply is no longer here.' }, { status: 404 });
      if (saved.tutorReply) return Response.json({ reply: saved }, { headers: NO_STORE });
      return answer(caller, view, saved, all);
    }

    const afterTurn = Number(body.afterTurn);
    const anchor = Number.isInteger(afterTurn) ? anchorOf(transcript, afterTurn) : null;
    if (!anchor) return Response.json({ error: 'That line is not in this seminar.' }, { status: 400 });
    const text = typeof body.body === 'string' ? body.body.trim() : '';
    if (!text) return Response.json({ error: 'Write a reply to send.' }, { status: 400 });
    if (text.length > REPLY_MAX) return Response.json({ error: `Keep a reply under ${REPLY_MAX} characters.` }, { status: 400 });

    // Saved first, so the member's words are kept even if the Tutor fails.
    const { data, error } = await caller.db
      .from('seminar_dialogue_replies')
      .insert({
        user_id: caller.userId,
        course_id: courseId,
        unit_number: n,
        transcript_version: transcript.version ?? null,
        after_turn: afterTurn,
        anchor_speaker: anchor.speaker,
        anchor_excerpt: anchor.excerpt,
        body: text,
      })
      .select(COLUMNS)
      .single();
    if (error) throw error;
    const saved = toDialogueReply(data as DialogueReplyRow);
    return answer(caller, view, saved, [...all, saved]);
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}

export async function DELETE(request: Request, ctx: Params) {
  try {
    const r = await unitOf(request, ctx);
    if (r instanceof Response) return r;
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return Response.json({ error: 'Which reply?' }, { status: 400 });
    const { error } = await r.caller.db
      .from('seminar_dialogue_replies')
      .delete()
      .eq('id', id)
      .eq('user_id', r.caller.userId)
      .eq('course_id', r.courseId)
      .eq('unit_number', r.n);
    if (error) throw error;
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}
