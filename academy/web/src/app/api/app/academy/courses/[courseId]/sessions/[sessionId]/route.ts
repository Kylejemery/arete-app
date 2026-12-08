import { appCaller, appError } from '@/lib/app-academy-auth';
import { appLesson, canOpenCourse } from '@/lib/app-academy';

// GET /api/app/academy/courses/<courseId>/sessions/<n> — one lesson for the
// app's native reader. Bearer-authenticated (see lib/app-academy-auth.ts).
//
// Standing is enforced here: a free member gets PHIL 701 only. The completion
// gate (session N opens once N-1's quiz is passed) is applied by the app from
// session_progress, as the web course page applies it in the browser.

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ courseId: string; sessionId: string }> },
) {
  try {
    const caller = await appCaller(request);
    const { courseId, sessionId } = await params;
    const n = Number(sessionId);
    if (!Number.isInteger(n) || n < 1) {
      return Response.json({ error: 'No such session.' }, { status: 404 });
    }
    if (!canOpenCourse(courseId, caller)) {
      return Response.json({ error: 'This course is part of Arete Premium.', upgrade: true }, { status: 403 });
    }
    const lesson = appLesson(courseId, n);
    if (!lesson) return Response.json({ error: 'No such session.' }, { status: 404 });
    return Response.json({ lesson }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return appError(err);
  }
}
