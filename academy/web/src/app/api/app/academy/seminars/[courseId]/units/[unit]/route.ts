import { appCaller, appError } from '@/lib/app-academy-auth';
import { appSeminarUnit, bearerOf, isSeminarCourse, seminarErrorResponse, seminarUnit } from '@/lib/app-seminar';

// /api/app/academy/seminars/<courseId>/units/<n> — one Seminar Track unit for
// the Arete app's reader: its readings (by licence, as the web classroom
// prints them), the seminar transcript and the size of its quiz. The quiz and
// the Proctor use the course routes under /courses/<courseId>/sessions/<n>.

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ courseId: string; unit: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    await appCaller(request);
    const { courseId, unit } = await params;
    const n = Number(unit);
    if (!isSeminarCourse(courseId) || !Number.isInteger(n) || n < 1) {
      return Response.json({ error: 'No such unit.' }, { status: 404 });
    }
    const view = await seminarUnit(bearerOf(request), courseId, n);
    return Response.json(appSeminarUnit(view), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return seminarErrorResponse(err) ?? appError(err);
  }
}
