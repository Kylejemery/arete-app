import { appCaller, appError } from '@/lib/app-academy-auth';
import { appSeminarCourse, bearerOf, isSeminarCourse, seminarCourse, seminarErrorResponse } from '@/lib/app-seminar';

// /api/app/academy/seminars/<courseId> — a Seminar Track course (sem-NNN) for
// the Arete app: the course and its units. Read through the Railway server's
// /api/seminar/* routes with the member's token, as the web classroom reads
// it, so the same rules decide what the member sees.

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ courseId: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    await appCaller(request);
    const { courseId } = await params;
    if (!isSeminarCourse(courseId)) return Response.json({ error: 'No such seminar.' }, { status: 404 });
    const view = await seminarCourse(bearerOf(request), courseId);
    return Response.json(appSeminarCourse(view), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}
