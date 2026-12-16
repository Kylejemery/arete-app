import { NextRequest, NextResponse } from 'next/server'
import { evaluateDialogue, EvaluationInputError, type EvaluateInput } from '@/lib/proctor-evaluator'

// POST /api/academy/evaluate — the Evaluator judges a Socratic dialogue.
// The prompt, model, validation and outcome fan-out live in
// lib/proctor-evaluator.ts, shared with the Arete app's Proctor route.
//
// Body: {
//   courseId, sessionId, capstone?, turnCount,
//   objectives: [{ id, description }],
//   transcript: [{ role: 'user'|'assistant', content }],
//   priorStatus: [{ objective_id, status, stagnation? }],
//   helped?: [{ objective_id, recheckFromTurn }],  // the stuck student ladder
//   review?: { objective_id, description, answerTurn },  // spaced review
// }

export const maxDuration = 120

export async function POST(req: NextRequest) {
  let body: EvaluateInput
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  try {
    return NextResponse.json(await evaluateDialogue(body))
  } catch (e) {
    if (e instanceof EvaluationInputError) return NextResponse.json({ error: e.message }, { status: 400 })
    return NextResponse.json({ error: 'The Evaluator is unavailable' }, { status: 502 })
  }
}
