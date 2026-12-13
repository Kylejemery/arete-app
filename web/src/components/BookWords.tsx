'use client';

import { useState } from 'react';
import GlassCard from '@/components/GlassCard';
import {
  addBookWord,
  cleanWord,
  defineBookWord,
  deleteBookWord,
  lookupWord,
  sortWords,
  SOURCE_LABEL,
  updateBookWord,
  type BookWord,
} from '@/lib/bookWords';

/**
 * A book's word list, shown on the book's page under the notes. The reader
 * types a word they did not know; it is saved at once and then looked up in a
 * free dictionary (lib/bookWords.ts), and the definition is saved beside it.
 * Each word can be edited, looked up again or deleted. The web twin of the
 * mobile app's components/BookWords.tsx, on the same table.
 */

export const WORD_INPUT_ID = 'book-word-input';

const GOLD = '#c9a84c';
const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';
const SANS = 'var(--font-sans, system-ui)';
const TEXT = '#e6eef8';
const MUTED = '#9aa0a6';

const inputStyle = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: TEXT,
  fontFamily: SANS,
};

const kicker = (color = GOLD) => ({ fontFamily: MONO, color });

interface Props {
  book: { key: string; title: string; author: string | null };
  words: BookWord[];
  setWords: (update: (prev: BookWord[]) => BookWord[]) => void;
}

export default function BookWords({ book, words, setWords }: Props) {
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWord, setEditWord] = useState('');
  const [editDef, setEditDef] = useState('');
  const [editSource, setEditSource] = useState<BookWord['source']>(null);
  const [editPos, setEditPos] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editLooking, setEditLooking] = useState(false);

  const replace = (w: BookWord) => setWords(prev => sortWords(prev.map(x => (x.id === w.id ? w : x))));
  const setBusy = (id: string, on: boolean) =>
    setPending(prev => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const define = async (w: BookWord) => {
    setBusy(w.id, true);
    const saved = await defineBookWord(w);
    setBusy(w.id, false);
    if (saved) replace(saved);
    if (!saved?.definition) setNotice(`No dictionary had "${w.word}". You can look again or write a definition.`);
  };

  const add = async () => {
    const word = cleanWord(draft);
    if (!word) return;
    setNotice('');
    setAdding(true);
    const res = await addBookWord(book, word);
    setAdding(false);
    if (!res.ok) {
      setNotice(res.reason === 'duplicate'
        ? `"${word}" is already on this book's list.`
        : 'The word could not be saved. Try again in a moment.');
      return;
    }
    setDraft('');
    setWords(prev => sortWords([res.word, ...prev]));
    define(res.word);
  };

  const openEdit = (w: BookWord) => {
    setNotice('');
    setEditingId(w.id);
    setEditWord(w.word);
    setEditDef(w.definition ?? '');
    setEditSource(w.source);
    setEditPos(w.part_of_speech);
  };

  const lookAgainInEditor = async () => {
    setEditLooking(true);
    const found = await lookupWord(editWord);
    setEditLooking(false);
    if (!found) { setNotice(`No dictionary had "${cleanWord(editWord)}".`); return; }
    setNotice('');
    setEditDef(found.definition);
    setEditSource(found.source);
    setEditPos(found.partOfSpeech);
  };

  const saveEdit = async (original: BookWord) => {
    const word = cleanWord(editWord);
    if (!word) { setNotice('Write the word first.'); return; }
    const def = editDef.trim();
    const defChanged = def !== (original.definition ?? '');
    const wordChanged = word !== original.word;
    // A definition the reader typed is theirs ('reader'); one fetched in the
    // editor keeps its dictionary's name and part of speech.
    const fields: Parameters<typeof updateBookWord>[1] = { word };
    if (defChanged) {
      const typed = editSource === 'reader';
      fields.definition = def || null;
      fields.source = def ? (typed ? 'reader' : editSource) : null;
      fields.part_of_speech = def ? (typed ? original.part_of_speech : editPos) : null;
    }
    setEditSaving(true);
    const saved = await updateBookWord(original.id, fields);
    setEditSaving(false);
    if (!saved) {
      setNotice(wordChanged
        ? 'Not saved. That word may already be on this list.'
        : 'The word could not be saved. Try again in a moment.');
      return;
    }
    replace(saved);
    setEditingId(null);
    // A new word with the old definition left alone: look the new word up.
    if (wordChanged && !defChanged) define(saved);
  };

  const remove = async (w: BookWord) => {
    if (!window.confirm(`Delete "${w.word}" from this book's word list?`)) return;
    if (await deleteBookWord(w.id)) {
      setWords(prev => prev.filter(x => x.id !== w.id));
      setEditingId(null);
    } else {
      setNotice('The word could not be deleted. Try again in a moment.');
    }
  };

  return (
    <GlassCard>
      <div className="p-4">
        <div className="flex justify-between items-center mb-3">
          <span className="text-[10px] tracking-[1.8px] uppercase" style={kicker()}>Words</span>
          {words.length > 0 && (
            <span className="text-[10px] tracking-[1px] uppercase" style={kicker(MUTED)}>{words.length}</span>
          )}
        </div>

        <form
          className="flex gap-2"
          onSubmit={e => { e.preventDefault(); add(); }}
        >
          <input
            id={WORD_INPUT_ID}
            className="flex-1 min-w-0 px-4 py-2.5 rounded-xl text-[14px] outline-none"
            style={inputStyle}
            placeholder="A word you didn't know"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <button
            type="submit"
            disabled={!cleanWord(draft) || adding}
            className="rounded-xl px-4 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: MONO }}
          >
            {adding ? 'Adding' : 'Add'}
          </button>
        </form>
        {notice && (
          <p className="mt-2 text-[12px]" style={{ fontFamily: MONO, color: '#e0b46c' }}>{notice}</p>
        )}

        {words.length === 0 ? (
          <p className="text-[13px] italic text-center py-3 mt-1" style={{ fontFamily: SERIF, color: MUTED }}>
            No words yet. Add one you met in this book and its definition is saved with it.
          </p>
        ) : (
          <div className="flex flex-col gap-2 mt-3">
            {words.map(w => {
              if (editingId === w.id) {
                return (
                  <div
                    key={w.id}
                    className="flex flex-col gap-2 px-3 py-3 rounded-xl"
                    style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
                  >
                    <input
                      className="px-3 py-2 rounded-xl text-[14px] outline-none"
                      style={inputStyle}
                      value={editWord}
                      onChange={e => setEditWord(e.target.value)}
                      placeholder="Word"
                      spellCheck={false}
                    />
                    <textarea
                      className="px-3 py-2 rounded-xl text-[14px] outline-none min-h-[90px] resize-y"
                      style={inputStyle}
                      value={editDef}
                      onChange={e => { setEditDef(e.target.value); setEditSource('reader'); }}
                      placeholder="Definition"
                    />
                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        onClick={() => { setEditingId(null); setNotice(''); }}
                        className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                        style={kicker(MUTED)}
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => saveEdit(w)}
                        disabled={editSaving}
                        className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90 disabled:opacity-60"
                        style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: MONO }}
                      >
                        {editSaving ? 'Saving' : 'Save'}
                      </button>
                      <span className="flex-1" />
                      <button
                        onClick={lookAgainInEditor}
                        disabled={editLooking}
                        className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70 disabled:opacity-50"
                        style={kicker()}
                      >
                        {editLooking ? 'Looking' : 'Look up again'}
                      </button>
                      <button
                        onClick={() => remove(w)}
                        className="text-[10px] tracking-[1px] uppercase transition-colors hover:text-red-400"
                        style={kicker(MUTED)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={w.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openEdit(w)}
                  onKeyDown={e => { if (e.key === 'Enter') openEdit(w); }}
                  className="px-3 py-3 rounded-xl cursor-pointer transition-colors hover:bg-white/[0.05]"
                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
                  title="Edit this word"
                >
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="text-[16px] font-semibold" style={{ fontFamily: SERIF, color: TEXT }}>{w.word}</span>
                    {w.part_of_speech && w.source !== 'reader' && (
                      <span className="text-[12px] italic" style={{ fontFamily: SERIF, color: GOLD }}>{w.part_of_speech}</span>
                    )}
                  </div>
                  {pending.has(w.id) ? (
                    <p className="text-[13px] italic" style={{ fontFamily: SERIF, color: MUTED }}>Looking it up</p>
                  ) : w.definition ? (
                    <>
                      <p className="text-[14px] leading-relaxed whitespace-pre-wrap" style={{ fontFamily: SANS, color: '#e0e0e0' }}>
                        {w.definition}
                      </p>
                      {w.source && (
                        <p className="text-[10px] tracking-[0.8px] uppercase mt-1.5" style={kicker('#777')}>
                          {SOURCE_LABEL[w.source]}
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-3 flex-wrap" onClick={e => e.stopPropagation()}>
                      <span className="text-[13px] italic" style={{ fontFamily: SERIF, color: MUTED }}>No definition found.</span>
                      <button
                        onClick={() => define(w)}
                        className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                        style={kicker()}
                      >
                        Look again
                      </button>
                      <button
                        onClick={() => openEdit(w)}
                        className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                        style={kicker()}
                      >
                        Write one
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </GlassCard>
  );
}
