'use client';

import { use, useEffect, useState } from 'react';
import { ag, EmptyNote } from '@/components/agora';
import ExhibitTemplate from '@/components/exhibits/ExhibitTemplate';
import { getExhibit, getNextStep, type Exhibit, type NextStep } from '@/lib/exhibits';
import { logEvent } from '@/lib/events';

/**
 * One exhibit. Fetched by slug, so a workshop exhibit opens here for
 * testing while staying absent from the Garden index. Everything drawn on
 * this page is drawn by the template.
 */
export default function ExhibitPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [exhibit, setExhibit] = useState<Exhibit | null>(null);
  const [nextStep, setNextStep] = useState<NextStep | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // getNextStep never throws, so a missing next step leaves the
        // exhibit itself drawing as before.
        const [row, step] = await Promise.all([getExhibit(slug), getNextStep(slug)]);
        if (cancelled) return;
        if (!row) { setState('missing'); return; }
        setExhibit(row);
        setNextStep(step);
        setState('ready');
        // So the Cabinet knows which exhibits this member has used.
        logEvent('exhibit_opened', { slug: row.slug });
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  if (state === 'ready' && exhibit) return <ExhibitTemplate exhibit={exhibit} nextStep={nextStep} />;

  return (
    <div style={{ padding: 48, color: ag.muted }}>
      {state === 'loading' ? (
        <EmptyNote>Loading</EmptyNote>
      ) : (
        <EmptyNote>
          {state === 'missing' ? 'Nothing is planted here.' : 'This exhibit could not be reached.'}
        </EmptyNote>
      )}
    </div>
  );
}
