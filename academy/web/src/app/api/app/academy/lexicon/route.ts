import { appCaller, appError } from '@/lib/app-academy-auth';
import { PHIL_701_LEXICON } from '@/data/lexicon';

// /api/app/academy/lexicon — the Greek term lexicon for the Arete app. Lesson
// text marks a term as {{id|shown text}}; the app looks the id up here to show
// its definition, as the web's GreekTerm popover does, and lists the whole
// lexicon on its own screen. Open to every signed-in member, as on the web.

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await appCaller(request);
    return Response.json({
      terms: PHIL_701_LEXICON.map(e => ({
        id: e.id,
        greek: e.greek,
        transliteration: e.transliteration,
        pronunciation: e.pronunciation,
        partOfSpeech: e.partOfSpeech,
        literalMeaning: e.literalMeaning,
        stoicMeaning: e.stoicMeaning,
        translationNote: e.translationNote,
        relatedTerms: e.relatedTerms,
      })),
    }, { headers: { 'Cache-Control': 'private, max-age=3600' } });
  } catch (err) {
    return appError(err);
  }
}
