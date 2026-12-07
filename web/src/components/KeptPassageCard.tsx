'use client';

import Link from 'next/link';
import GlassCard from '@/components/GlassCard';
import { bookHref, type BookNote } from '@/lib/bookNotes';
import PassageQuestionBlock from '@/components/PassageQuestionBlock';

const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';

// Focus, under the reading card: the passage kept most recently, with the
// Cabinet's question on it. The passage links to its book's notes.
// Mobile twin: components/KeptPassageCard.tsx.
export default function KeptPassageCard({
  note,
  onUpdated,
}: {
  note: BookNote;
  onUpdated: (note: BookNote) => void;
}) {
  return (
    <div className="px-4 pb-4">
      <GlassCard>
        <div className="p-4 flex flex-col" style={{ borderLeft: '3px solid #c9a84c' }}>
          <div className="text-[10px] tracking-[1.6px] uppercase mb-2" style={{ fontFamily: MONO, color: '#c9a84c' }}>
            Passage you kept
          </div>
          <Link
            href={bookHref({ key: note.book_key, title: note.book_title, author: note.book_author })}
            className="transition-opacity hover:opacity-85"
            title={`Notes for ${note.book_title}`}
          >
            <p
              className="text-[15px] italic leading-relaxed pl-3 whitespace-pre-wrap line-clamp-4"
              style={{ fontFamily: SERIF, color: '#e0d5b5', borderLeft: '2px solid rgba(201,168,76,0.5)' }}
            >
              {note.body}
            </p>
            <p className="text-[11px] mt-1.5 truncate" style={{ fontFamily: MONO, color: '#9aa0a6' }}>
              {note.book_title}{note.page != null ? `, p. ${note.page}` : ''}
            </p>
          </Link>
          <PassageQuestionBlock note={note} onUpdated={onUpdated} />
        </div>
      </GlassCard>
    </div>
  );
}
