import Anthropic from '@anthropic-ai/sdk'
import { createAdminClient } from '@/lib/supabase-admin'
import { isDoctoralCourse } from '@/lib/doctoral'
import { shownAfterHelp, type HelpedObjective } from '@/lib/proctor-ladder'
import type { ReviewForEvaluation } from '@/lib/spaced-review'

// The Evaluator: judges a Socratic dialogue against the session's objectives.
// Shared by POST /api/academy/evaluate (the web course page) and the Arete
// app's Proctor route, so both are assessed by the same prompt, model and
// validation.
//
// Two-role architecture: the Proctor teaches, the Evaluator judges. This is
// a separate call with its own system prompt; it receives the objectives
// rubric + transcript + prior status and returns structured JSON. Code — not
// the model — makes the final gating decision (validation layer below).

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const EVALUATOR_SYSTEM = `You are an assessment evaluator for Arete Academy, a Stoic philosophy formation program. You review Socratic dialogue transcripts between a Proctor and a student and assess whether the student has demonstrated mastery of specific learning objectives.

You will receive:
1. A list of learning objectives with IDs
2. The dialogue transcript so far

For each objective, assign exactly one status:

- "not_demonstrated" — The student has not addressed this objective, or attempts show misunderstanding.
- "partial" — The student can recite or recognize the concept but has not applied it independently, OR applied it with significant Proctor scaffolding.
- "demonstrated" — The student has articulated the concept in their own words AND applied it correctly to at least one scenario without the Proctor supplying the answer.

Assessment rules:

RECITATION IS NOT MASTERY. A student quoting a definition (even correctly) earns at most "partial". "Demonstrated" requires the student to apply the concept to a case, generate their own example, or correctly analyze a scenario the Proctor posed.

SCAFFOLDED ANSWERS ARE PARTIAL. If the Proctor led the student to the answer through heavy hints and the student merely confirmed, that is "partial". The student must carry the reasoning load themselves.

AGREEMENT IS NOT EVIDENCE. "Yes, that makes sense" or "I understand now" is not demonstration. Ignore all student claims about their own understanding. Assess only what they have shown.

EVIDENCE IS MANDATORY. For any "partial" or "demonstrated" status, you must quote the specific student utterance(s) that justify it, verbatim from the transcript. If you cannot find a quote, the status is "not_demonstrated".

NO GRADE DRIFT. Do not upgrade a status out of sympathy, dialogue length, or effort. A long conversation with no demonstration is still "not_demonstrated".

MISCONCEPTIONS OVERRIDE. If the student demonstrated an objective earlier but later reveals a misconception about the same concept, downgrade to "partial" and note the misconception.

Respond ONLY with valid JSON matching the provided schema. No preamble, no markdown fences, no commentary outside the JSON.`

const CAPSTONE_APPENDIX = `

This is a capstone assessment. "Demonstrated" additionally requires the student to handle a scenario type not covered verbatim in course material. Application to memorized examples earns at most "partial".`

// Courses numbered 8xx are doctoral research seminars.
const DOCTORAL_APPENDIX = `

This is a doctoral research seminar (course code 8xx). "Demonstrated" additionally requires: every claim the student makes about an ancient text carries a locus (author and passage), and none is misattributed; any scholar the student names is represented as that scholar holds the position; any formal step (an indemonstrable, a thema, a reduction) is correct, with the indemonstrables numbered as in Diogenes Laertius 7.80 to 81; and where the evidence is thin or reconstructed the student says so. A doctrinal error on these fundamentals caps the objective at "partial" and must be listed under misconceptions.`

// The stuck student ladder (lib/proctor-ladder.ts): an objective the Proctor
// gave heavy help with needs one new case handled alone before it counts.
const HELPED_APPENDIX = `

HELPED OBJECTIVES. Some objectives may be listed under HELPED OBJECTIVES. For each of these the Proctor gave the student heavy help earlier (a worked parallel case, or a choice between two answers), so what the student said about it before or straight after that help earns at most "partial". "Demonstrated" for a helped objective requires that the student handled, in their own words and with no hint, worked step or choice of answers from the Proctor, the new case the Proctor posed at the turn given, and every evidence quote for it must come from a student turn after that turn. Where no new case has been posed yet, the status is at most "partial".`

// Spaced review (lib/spaced-review.ts): the dialogue opened with one question
// on an objective from an earlier session, and that answer is judged too.
const REVIEW_APPENDIX = `

REVIEW OBJECTIVE. One more objective may be listed under REVIEW OBJECTIVE. It belongs to an earlier session the student has already passed: the dialogue opened with a question on it, and the student answered from memory at the turn given. Return one entry for it in "objectives", with its objective_id, like the others, but judge it on that one answer alone, and by recall, not by the rule on application: "demonstrated" if the answer gives the substance of the objective correctly in the student's own words; "partial" if it gives part of it, or the gist with a real gap or error; "not_demonstrated" if the student could not recall it, got it wrong, or did not answer the question. Every evidence quote for it must come from that turn. What the student says later in the dialogue, after the Proctor has responded, does not count for it, and it has no bearing on the other objectives.`

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    objectives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          objective_id: { type: 'string' },
          status: { type: 'string', enum: ['not_demonstrated', 'partial', 'demonstrated'] },
          evidence: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                student_quote: { type: 'string' },
                turn: { type: 'integer' },
              },
              required: ['student_quote', 'turn'],
              additionalProperties: false,
            },
          },
          assessment_note: { type: 'string' },
          misconceptions: { type: 'array', items: { type: 'string' } },
        },
        required: ['objective_id', 'status', 'evidence', 'assessment_note', 'misconceptions'],
        additionalProperties: false,
      },
    },
    session_recommendation: { type: 'string', enum: ['continue', 'complete', 'remediate'] },
    suggested_focus: { type: 'array', items: { type: 'string' } },
    capstone_ready: { type: 'boolean' },
  },
  required: ['objectives', 'session_recommendation', 'suggested_focus', 'capstone_ready'],
  additionalProperties: false,
} as const

export type Status = 'not_demonstrated' | 'partial' | 'demonstrated'
const STATUS_RANK: Record<Status, number> = { not_demonstrated: 0, partial: 1, demonstrated: 2 }

export interface ObjResult {
  objective_id: string
  status: Status
  evidence: { student_quote: string; turn: number }[]
  assessment_note: string
  misconceptions: string[]
}
export interface EvalResult {
  objectives: ObjResult[]
  session_recommendation: 'continue' | 'complete' | 'remediate'
  suggested_focus: string[]
  capstone_ready: boolean
}

// Normalize for near-verbatim quote matching: lowercase, straighten quotes,
// collapse whitespace, drop punctuation that transcription tends to vary.
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[.,;:!?"'()—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface EvaluateInput {
  courseId?: string
  sessionId?: number
  userId?: string
  capstone?: boolean
  turnCount?: number
  objectives?: { id: string; description: string }[]
  transcript?: { role: 'user' | 'assistant'; content: string }[]
  priorStatus?: { objective_id: string; status: Status; stagnation?: number }[]
  /**
   * Objectives the Proctor gave heavy help with (the stuck student ladder,
   * rung 3 and up) that have not yet been shown on a new case. Positions
   * count from 0 in the transcript as sent.
   */
  helped?: HelpedObjective[]
  /**
   * Spaced review: the objective from an earlier session that the dialogue
   * opened on, with the position of the student's answer in the transcript
   * as sent. Judged alongside the session's objectives and returned apart
   * from them, under `review`.
   */
  review?: ReviewForEvaluation | null
}

const HELPED_NOTE = '[Helped: the Proctor gave a worked case or a choice of answers for this objective, so it needs one new case answered without help before it counts.]'

/** The verdict on a spaced review answer. It is not one of the session's objectives. */
export interface ReviewVerdict { objective_id: string; status: Status; assessment_note: string }

export type Evaluation = EvalResult & { evaluated_at_turn: number; review?: ReviewVerdict | null }

/** The request itself is malformed (the route answers 400). */
export class EvaluationInputError extends Error {}
/** The model call or its validation failed (the route answers 502). */
export class EvaluatorUnavailable extends Error {
  constructor() { super('The Evaluator is unavailable') }
}

export async function evaluateDialogue(body: EvaluateInput): Promise<Evaluation> {
  const objectives = body.objectives
  const sent = body.transcript ?? []
  const transcript = sent.slice(-60)
  const priorStatus = body.priorStatus ?? []
  // Helped objectives, with the new case's position moved to match the part
  // of the transcript that is kept. Anything malformed is dropped.
  const dropped = Array.isArray(sent) ? sent.length - transcript.length : 0
  const helped = new Map<string, number | null>()
  for (const h of Array.isArray(body.helped) ? body.helped : []) {
    if (!h || typeof h.objective_id !== 'string') continue
    const at = typeof h.recheckFromTurn === 'number' && Number.isInteger(h.recheckFromTurn)
      ? Math.max(0, h.recheckFromTurn - dropped)
      : null
    helped.set(h.objective_id, at)
  }
  if (!Array.isArray(objectives) || objectives.length === 0 || objectives.length > 12) {
    throw new EvaluationInputError('objectives must be 1-12 entries')
  }
  if (!Array.isArray(transcript) || transcript.length === 0) {
    throw new EvaluationInputError('transcript required')
  }
  for (const m of transcript) {
    if ((m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string' || m.content.length > 12000) {
      throw new EvaluationInputError('Malformed transcript message')
    }
  }

  // The review objective, when its answer is still inside the part of the
  // transcript that is kept and it is not also one of this session's own.
  const rv = body.review
  const reviewTurn = rv && typeof rv.objective_id === 'string' && typeof rv.description === 'string'
    && Number.isInteger(rv.answerTurn) && rv.answerTurn - dropped >= 0 && rv.answerTurn - dropped < transcript.length
    && transcript[rv.answerTurn - dropped].role === 'user' && !objectives.some(o => o.id === rv.objective_id)
    ? rv.answerTurn - dropped
    : null
  const reviewObjective = rv && reviewTurn !== null ? { id: rv.objective_id, description: rv.description.slice(0, 600) } : null
  // Everything the model must return an entry for.
  const judged = reviewObjective ? [...objectives, reviewObjective] : objectives

  const transcriptText = transcript
    .map((m, i) => `[turn ${i + 1}] ${m.role === 'user' ? 'STUDENT' : 'PROCTOR'}: ${m.content}`)
    .join('\n\n')
  const studentTextNorm = normalize(
    transcript.filter(m => m.role === 'user').map(m => m.content).join(' \n ')
  )
  const priorById = new Map(priorStatus.map(p => [p.objective_id, p]))

  const helpedHere = objectives.filter(o => helped.has(o.id))
  const helpedText = helpedHere.length === 0 ? '' : `

HELPED OBJECTIVES (heavy help was given; see the rule on helped objectives):
${JSON.stringify(helpedHere.map(o => {
    const at = helped.get(o.id)
    return {
      objective_id: o.id,
      new_case: at === null || at === undefined
        ? 'none posed yet: at most "partial"'
        : `posed by the Proctor at turn ${at + 1}; only student turns after it can show this objective`,
    }
  }), null, 2)}`

  const reviewText = !reviewObjective ? '' : `

REVIEW OBJECTIVE (from an earlier session; see the rule on the review objective):
${JSON.stringify({
    objective_id: reviewObjective.id,
    description: reviewObjective.description,
    answered_at: `turn ${reviewTurn! + 1}; judge it on that student turn alone`,
  }, null, 2)}`

  const userMessage = `LEARNING OBJECTIVES:
${JSON.stringify(objectives.map(o => ({ objective_id: o.id, description: o.description })), null, 2)}

TRANSCRIPT:
${transcriptText}

PRIOR OBJECTIVE STATUS (from previous evaluations this session, if any):
${JSON.stringify(priorStatus, null, 2)}

Assess each objective. A previously "demonstrated" objective stays demonstrated unless the transcript reveals a contradicting misconception.${helpedText}${reviewText}`

  const system = EVALUATOR_SYSTEM
    + (body.capstone ? CAPSTONE_APPENDIX : '')
    + (isDoctoralCourse(body.courseId) ? DOCTORAL_APPENDIX : '')
    + (helpedHere.length > 0 ? HELPED_APPENDIX : '')
    + (reviewObjective ? REVIEW_APPENDIX : '')

  // Run the evaluator; on validation failure, retry once with the errors appended.
  const runOnce = async (extraNote?: string): Promise<EvalResult> => {
    const response = await client.messages.create({
      model: 'claude-opus-4-8',
      max_tokens: 8000,
      thinking: { type: 'adaptive' },
      system,
      messages: [{ role: 'user', content: extraNote ? `${userMessage}\n\nNOTE — your previous evaluation was rejected by validation: ${extraNote}. Correct these problems.` : userMessage }],
      output_config: { format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
    })
    const text = response.content.find(b => b.type === 'text')
    if (!text || text.type !== 'text') throw new Error('No evaluator output')
    return JSON.parse(text.text) as EvalResult
  }

  // Validation layer: (2) every rubric id exactly once; (3) evidence quotes
  // present and near-verbatim for partial/demonstrated. Returns error text or null.
  const validate = (r: EvalResult): string | null => {
    const errors: string[] = []
    const ids = r.objectives.map(o => o.objective_id)
    for (const o of judged) {
      const n = ids.filter(id => id === o.id).length
      if (n !== 1) errors.push(`objective_id ${o.id} appears ${n} times (must be exactly once)`)
    }
    for (const id of ids) {
      if (!judged.some(o => o.id === id)) errors.push(`unknown objective_id ${id}`)
    }
    for (const o of r.objectives) {
      if (o.status !== 'not_demonstrated') {
        if (o.evidence.length === 0) {
          errors.push(`${o.objective_id}: status "${o.status}" requires at least one evidence quote`)
        } else {
          for (const ev of o.evidence) {
            const q = normalize(ev.student_quote)
            if (q.length < 3 || !studentTextNorm.includes(q)) {
              errors.push(`${o.objective_id}: evidence quote not found verbatim in the student's utterances: "${ev.student_quote.slice(0, 80)}"`)
            }
          }
        }
      }
    }
    return errors.length ? errors.join('; ') : null
  }

  try {
    let result = await runOnce()
    let problems = validate(result)
    if (problems) {
      result = await runOnce(problems)
      problems = validate(result)
    }

    // Fail-safe enforcement after the retry: statuses whose evidence still
    // fails validation are downgraded to not_demonstrated rather than trusted.
    if (problems) {
      const badIds = new Set(
        result.objectives
          .filter(o => o.status !== 'not_demonstrated' && (
            o.evidence.length === 0 ||
            o.evidence.some(ev => !studentTextNorm.includes(normalize(ev.student_quote)))
          ))
          .map(o => o.objective_id)
      )
      for (const o of result.objectives) {
        if (badIds.has(o.objective_id)) {
          o.status = 'not_demonstrated'
          o.evidence = []
          o.assessment_note = `${o.assessment_note} [Downgraded by validation: evidence could not be verified in transcript.]`
        }
      }
      // Ensure every rubric id present exactly once, synthesizing gaps.
      const seen = new Set<string>()
      result.objectives = result.objectives.filter(o => {
        if (seen.has(o.objective_id) || !judged.some(x => x.id === o.objective_id)) return false
        seen.add(o.objective_id)
        return true
      })
      for (const o of objectives) {
        if (!seen.has(o.id)) {
          result.objectives.push({
            objective_id: o.id,
            status: priorById.get(o.id)?.status ?? 'not_demonstrated',
            evidence: [],
            assessment_note: 'Not assessed by the evaluator this round; prior status carried forward.',
            misconceptions: [],
          })
        }
      }
    }

    // Spaced review: the review objective's entry is taken out here, so
    // nothing below (the recommendation, the outcome score, what callers
    // save as the session's standing) counts it. Its evidence must come from
    // the answer to the opening question; otherwise there is no verdict and
    // the review stays open for the next assessment.
    let review: ReviewVerdict | null = null
    if (reviewObjective && reviewTurn !== null) {
      const entry = result.objectives.find(o => o.objective_id === reviewObjective.id)
      result.objectives = result.objectives.filter(o => o.objective_id !== reviewObjective.id)
      if (entry) {
        const answer = normalize(transcript[reviewTurn].content)
        const quoted = entry.evidence.some(ev => {
          const q = normalize(ev.student_quote)
          return q.length >= 3 && answer.includes(q)
        })
        // An entry the validation above had to downgrade is not a verdict.
        const downgraded = entry.assessment_note.includes('[Downgraded by validation')
        if (!downgraded && (entry.status === 'not_demonstrated' || quoted)) {
          review = { objective_id: entry.objective_id, status: entry.status, assessment_note: entry.assessment_note }
        }
      }
    }

    // (4) Monotonicity: status may only move backward if misconceptions is
    // non-empty; otherwise restore the prior (higher) status.
    for (const o of result.objectives) {
      const prior = priorById.get(o.objective_id)
      if (prior && STATUS_RANK[o.status] < STATUS_RANK[prior.status] && o.misconceptions.length === 0) {
        o.status = prior.status
        o.assessment_note = `${o.assessment_note} [Monotonicity: restored prior status "${prior.status}" — downgrade requires a noted misconception.]`
      }
    }

    // (5) The honest pass. A helped objective counts as demonstrated only on
    // evidence from after its new case was posed; otherwise it is held at
    // "partial", whatever the model returned. An objective that already
    // stood as demonstrated before this assessment is left alone.
    for (const o of result.objectives) {
      if (o.status !== 'demonstrated' || !helped.has(o.objective_id)) continue
      if (priorById.get(o.objective_id)?.status === 'demonstrated') continue
      const shown = shownAfterHelp(
        o.evidence.map(ev => ev.student_quote), transcript, helped.get(o.objective_id), normalize,
      )
      if (!shown) {
        o.status = 'partial'
        o.assessment_note = `${o.assessment_note} ${HELPED_NOTE}`
      }
    }

    // Code, not the model, decides. Recompute the recommendation:
    const allDemonstrated = result.objectives.every(o => o.status === 'demonstrated')
    const stagnated = result.objectives.some(o =>
      o.status === 'not_demonstrated' && (priorById.get(o.objective_id)?.stagnation ?? 0) >= 3
    )
    result.session_recommendation = allDemonstrated ? 'complete' : stagnated ? 'remediate' : 'continue'
    result.suggested_focus = result.objectives
      .filter(o => o.status !== 'demonstrated')
      .map(o => o.objective_id)

    // Learning-system outcome fan-out (Phase A): map the session-level verdict
    // onto every Proctor request logged for this (student, course, session) in
    // retrieval_log, so retrievals can be joined to what happened downstream.
    // Later evaluations of the same session overwrite earlier ones — the most
    // informed verdict wins. Advisory: a failure here never blocks the result.
    if (body.userId && typeof body.sessionId === 'number' && body.courseId) {
      try {
        const admin = createAdminClient()
        const { data: reqRows } = await admin
          .from('retrieval_log')
          .select('request_id, agent')
          .eq('student_id', body.userId)
          .eq('course_id', body.courseId)
          .eq('session_id', body.sessionId)
          .eq('agent', 'socratic-proctor')
          .limit(1000)
        const requestIds = [...new Set((reqRows ?? []).map(r => r.request_id as string))]
        if (requestIds.length > 0) {
          const score =
            result.objectives.reduce((sum, o) => sum + STATUS_RANK[o.status], 0) /
            (2 * result.objectives.length)
          const outcome = allDemonstrated
            ? 'objective_demonstrated'
            : score >= 0.25 ? 'objective_partial' : 'objective_failed'
          const rows = requestIds.map(request_id => ({
            request_id,
            agent: 'socratic-proctor',
            student_id: body.userId,
            session_id: body.sessionId,
            course_id: body.courseId,
            outcome,
            outcome_source: 'evaluator',
            score,
          }))
          await admin.from('response_outcomes').upsert(rows, { onConflict: 'request_id' })
        }
      } catch (e) {
        console.warn('[academy/evaluate] outcome fan-out failed:', e)
      }
    }

    return { ...result, evaluated_at_turn: body.turnCount ?? transcript.length, ...(reviewObjective ? { review } : {}) }
  } catch (e) {
    console.error('[academy/evaluate]', e)
    throw new EvaluatorUnavailable()
  }
}
