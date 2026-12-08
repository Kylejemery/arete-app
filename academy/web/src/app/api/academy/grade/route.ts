import { NextRequest, NextResponse } from 'next/server'
import { gradeOpenAnswers, GradingError, type GradeItem } from '@/lib/proctor-grading'

// POST /api/academy/grade — the Proctor grades open-text quiz answers.
//
// Body: { courseId, sessionId, items: [{ index, question, referenceAnswer, studentAnswer }] }
// Returns: { results: [{ index, verdict: 'correct'|'partial'|'incorrect', feedback }] }
//
// Auth is enforced by the session middleware (this route is not in
// PUBLIC_ROUTES). The prompt, model and parsing live in lib/proctor-grading.ts,
// shared with the Arete app's quiz API.

export const maxDuration = 120

export async function POST(req: NextRequest) {
  let body: { courseId?: string; sessionId?: number; items?: GradeItem[] }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const items = body.items
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
    return NextResponse.json({ error: 'items must be an array of 1-20 entries' }, { status: 400 })
  }
  for (const it of items) {
    if (
      typeof it.index !== 'number' ||
      typeof it.question !== 'string' ||
      typeof it.referenceAnswer !== 'string' ||
      typeof it.studentAnswer !== 'string' ||
      it.studentAnswer.length > 8000
    ) {
      return NextResponse.json({ error: 'Malformed grade item' }, { status: 400 })
    }
  }

  try {
    const results = await gradeOpenAnswers(body.courseId, body.sessionId, items)
    return NextResponse.json({ results })
  } catch (e) {
    if (e instanceof GradingError) {
      return NextResponse.json({ error: e.message }, { status: e.status })
    }
    console.error('[academy/grade]', e)
    return NextResponse.json({ error: 'Grading service unavailable' }, { status: 502 })
  }
}
