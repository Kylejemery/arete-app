'use client';

// The link under a Cabinet reply when a counselor recommends a Garden
// exhibit ([[EXHIBIT|slug]] on the server, server/lib/member-app-context.js).
// Mirrors components/ExhibitSuggestion.tsx on the phone. Nothing is saved.
import Link from 'next/link';
import type { CabinetExhibit } from '@/lib/claudeService';
import { logEvent } from '@/lib/events';

const BRANCH: Record<string, string> = { logic: 'Logic', physics: 'Physics', ethics: 'Ethics' };

export default function ExhibitSuggestion({ exhibit, onClose }: { exhibit: CabinetExhibit; onClose: () => void }) {
  const box = { background: 'rgba(201,168,76,0.06)', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 16 };
  const mono = { fontFamily: 'var(--font-mono, monospace)' };
  const branch = exhibit.branch && BRANCH[exhibit.branch] ? ` · ${BRANCH[exhibit.branch]}` : '';
  return (
    <div className="px-4 py-3 flex items-start justify-between gap-3" style={box}>
      <div className="space-y-1">
        <div className="text-[10px] tracking-[1.4px] uppercase" style={{ ...mono, color: '#c9a84c' }}>In the Garden{branch}</div>
        <div className="text-[15px] font-semibold" style={{ color: '#e6eef8' }}>{exhibit.title}</div>
        <Link
          href={`/garden/${exhibit.slug}`}
          onClick={() => { logEvent('cabinet_exhibit_opened', { slug: exhibit.slug }); onClose(); }}
          className="text-[13px] font-semibold"
          style={{ color: '#c9a84c' }}
        >
          Open the exhibit
        </Link>
      </div>
      <button onClick={onClose} className="text-[13px] flex-shrink-0" style={{ color: '#9aa0a6' }}>Close</button>
    </div>
  );
}
