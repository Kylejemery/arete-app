// Course prose rewritten from the whole corpus by academy/course-deepening.
//
// A course's <course>_deepened.ts holds one entry per rewritten session; the
// course file merges it over its own sessions with applyDeepened, so a session
// without an entry keeps the text written by hand. Each entry lists the corpus
// passages the prose cites, and the session view links each one to the
// Library (Kyle's rule: anything assigned from Arete clicks through to the
// text).

export interface DeepenedSource {
  /** "Marcus Aurelius, Meditations 4.3 (tr. George Long)" */
  label: string;
  author: string;
  work: string;
  /** rag_corpus id of the cited passage */
  chunk: string;
}

export interface DeepenedSession {
  briefing: string;
  /** PHIL 705 keeps its briefing in four fields; paragraphs joined by blank lines. */
  briefingFields?: {
    problem?: string;
    whyItMatters?: string;
    whatToWatchFor?: string;
    yourTask?: string;
  };
  parts: Array<{ title: string; content: string[] }>;
  sources: DeepenedSource[];
  model: string;
  generatedAt: string;
}

export function applyDeepened<T extends { id: number; briefing: string; parts: Array<{ title: string; content: string[] }> }>(
  sessions: T[],
  deepened: Record<number, DeepenedSession>,
): Array<T & { sources?: DeepenedSource[] }> {
  return sessions.map(s => {
    const d = deepened[s.id];
    return d ? { ...s, briefing: d.briefing, parts: d.parts, sources: d.sources } : s;
  });
}
