// Reading sessions live in one jsonb array on reading_data, written by both
// the phone app and the web app. The two once disagreed on order (the phone
// put new sessions first, the web appended them), so the stored order can't
// be trusted. Anything that shows or summarises sessions should go through
// newestFirst, and every writer should put a new session first.

type SessionLike = { id?: string | number | null; date?: string | null };

// Ids are Date.now() strings on both platforms, so they order by when the
// session was saved. Older rows without a numeric id fall back to their date.
export function sessionTime(s: SessionLike): number {
  const id = Number(s?.id);
  if (Number.isFinite(id) && id > 0) return id;
  const d = s?.date ? Date.parse(s.date) : NaN;
  return Number.isFinite(d) ? d : 0;
}

export function newestFirst<T extends SessionLike>(sessions: T[] | null | undefined): T[] {
  return [...(sessions ?? [])].sort((a, b) => sessionTime(b) - sessionTime(a));
}
