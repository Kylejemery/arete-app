// lib/corpus.js
//
// The model's two windows onto the corpus, plus the catalog it reads first.
// Read only: nothing here writes to Supabase.
//
// Fence: course prose is evidence-bearing teaching text, so it sees the
// research profile minus what a student surface must never carry
// (server/lib/corpus-fence.js): no synthesis (AI-written, never evidence), no
// concordance (editorial apparatus), no modern philosophy of mind, and no
// counterposition summaries (a manual for power reads as advice).

const EXCLUDED_TEXT_TYPES = ['synthesis', 'concordance', 'modern_primary', 'modern_summary', 'counterposition_summary'];
const EMBED_MODEL = 'text-embedding-3-small';
const CHUNK_COLUMNS = 'id, author, work, section_label, locator, chunk_index, chunk_text, text_type, translator, edition_year';
const MAX_RESULT_CHARS = 2400;
const MAX_NEIGHBOURS = 6;

async function must(promise, what) {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

function view(c, { full = false } = {}) {
  const text = c.chunk_text ?? '';
  const clipped = !full && text.length > MAX_RESULT_CHARS;
  return {
    id: c.id,
    author: c.author,
    work: c.work,
    locator: c.locator || c.section_label || null,
    text_type: c.text_type,
    translator: c.translator || null,
    text: clipped ? `${text.slice(0, MAX_RESULT_CHARS)} [truncated: read_passage gives the full text]` : text,
  };
}

class Corpus {
  constructor({ supabase, openai }) {
    this.supabase = supabase;
    this.openai = openai;
    this.seen = new Map(); // id -> full row, every chunk the model has been shown
  }

  remember(rows) {
    for (const r of rows) if (r?.id) this.seen.set(r.id, r);
    return rows;
  }

  async embed(text) {
    const res = await this.openai.embeddings.create({ model: EMBED_MODEL, input: text });
    return res.data[0].embedding;
  }

  async search({ query, author = null, max_results = 8 }) {
    const n = Math.max(1, Math.min(12, Number(max_results) || 8));
    const embedding = await this.embed(query);
    const hits = await must(this.supabase.rpc('match_rag_corpus', {
      query_embedding: embedding,
      match_count: n,
      filter_author: author || null,
      filter_language: 'english',
      exclude_text_types: EXCLUDED_TEXT_TYPES,
    }), 'match_rag_corpus');
    if (!hits.length) return [];
    // The RPC returns no locator or chunk_index; read the rows themselves so the
    // model sees the locator and read_passage can walk the neighbours.
    const rows = await this.byIds(hits.map(h => h.id));
    const order = new Map(hits.map((h, i) => [h.id, i]));
    rows.sort((a, b) => order.get(a.id) - order.get(b.id));
    return this.remember(rows).map(r => view(r));
  }

  async byIds(ids) {
    if (!ids.length) return [];
    return must(this.supabase.from('rag_corpus').select(CHUNK_COLUMNS).in('id', ids), 'rag_corpus by id');
  }

  async readPassage({ chunk_id, before = 0, after = 2 }, { cap = MAX_NEIGHBOURS } = {}) {
    const [c] = await this.byIds([chunk_id]);
    if (!c) return { error: `No passage with id ${chunk_id}.` };
    if (EXCLUDED_TEXT_TYPES.includes(c.text_type)) return { error: `Passage ${chunk_id} is outside what course prose may use.` };
    const b = Math.max(0, Math.min(cap, Number(before) || 0));
    const a = Math.max(0, Math.min(cap, Number(after) || 0));
    let rows = [c];
    if ((a || b) && Number.isInteger(c.chunk_index)) {
      rows = await must(
        this.supabase.from('rag_corpus').select(CHUNK_COLUMNS)
          .eq('author', c.author).eq('work', c.work)
          .gte('chunk_index', c.chunk_index - b).lte('chunk_index', c.chunk_index + a)
          .or('deprecated.is.null,deprecated.eq.false')
          .order('chunk_index', { ascending: true }),
        'rag_corpus neighbours'
      );
    }
    return this.remember(rows).map(r => view(r, { full: true }));
  }

  // Every (author, work, text_type) in the fenced corpus with a row count, so
  // the model knows what exists before it searches. Paged: the table holds
  // more rows than one select returns.
  async catalog() {
    const counts = new Map();
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
      const rows = await must(
        this.supabase.from('rag_corpus').select('author, work, text_type')
          .or('deprecated.is.null,deprecated.eq.false')
          .not('text_type', 'in', `(${EXCLUDED_TEXT_TYPES.join(',')})`)
          .order('id', { ascending: true })
          .range(from, from + PAGE - 1),
        'catalog'
      );
      for (const r of rows) {
        const k = `${r.text_type}\t${r.author}\t${r.work}`;
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      if (rows.length < PAGE) break;
    }
    return [...counts.entries()]
      .map(([k, n]) => { const [text_type, author, work] = k.split('\t'); return { text_type, author, work, n }; })
      .sort((x, y) => x.text_type.localeCompare(y.text_type) || x.author.localeCompare(y.author) || x.work.localeCompare(y.work));
  }
}

module.exports = { Corpus, EXCLUDED_TEXT_TYPES, view };
