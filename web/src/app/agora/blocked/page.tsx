'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { listBlocked, shortDate, unblockAuthor, type AgoraBlock } from '@/lib/agora';
import { ag, EmptyNote, GoldRule, Kicker, PageTitle, TextLink } from '@/components/agora';

// The readers you have blocked. Their essays and comments are hidden from
// you; unblocking brings them back.
export default function BlockedPage() {
  const router = useRouter();
  const [blocks, setBlocks] = useState<AgoraBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login?redirectTo=/agora/blocked'); return; }
      try {
        const b = await listBlocked();
        if (!cancelled) setBlocks(b);
      } catch {
        if (!cancelled) setError('The list could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [router]);

  const unblock = async (b: AgoraBlock) => {
    if (!confirm(`Unblock ${b.blocked_name}? Their essays and comments will appear for you again.`)) return;
    setError(null);
    try {
      await unblockAuthor(b.blocked_id);
      setBlocks(prev => prev.filter(x => x.blocked_id !== b.blocked_id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unblock them.');
    }
  };

  return (
    <div style={{ padding: '48px 24px 64px', maxWidth: 760, margin: '0 auto' }}>
      <div style={{ marginBottom: 28 }}><TextLink onClick={() => router.push('/agora')}>&larr; The Agora</TextLink></div>
      <Kicker>The Agora</Kicker>
      <PageTitle>Blocked readers</PageTitle>
      <GoldRule />
      <p style={{ fontSize: 15, lineHeight: 1.65, color: ag.body, maxWidth: 560, margin: '0 0 28px', fontFamily: ag.ui }}>
        You do not see their essays or comments in the Agora. They are not told.
      </p>
      {error && <p style={{ color: '#f87171', fontSize: 13, fontFamily: ag.ui, marginBottom: 16 }}>{error}</p>}
      {loading ? (
        <div style={{ color: ag.muted, fontFamily: ag.ui }}>Loading</div>
      ) : blocks.length === 0 ? (
        <EmptyNote>You have not blocked anyone.</EmptyNote>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {blocks.map(b => (
            <div key={b.blocked_id} style={{
              display: 'flex', alignItems: 'center', gap: 16, background: ag.card,
              border: `1px solid ${ag.border}`, borderRadius: 2, padding: '18px 22px',
            }}>
              <div style={{ flex: 1, fontFamily: ag.ui }}>
                <div style={{ fontSize: 15, color: ag.gold, fontWeight: 600 }}>{b.blocked_name}</div>
                <div style={{ fontSize: 12, color: ag.muted, marginTop: 4 }}>Blocked {shortDate(b.created_at)}</div>
              </div>
              <TextLink onClick={() => unblock(b)}>Unblock</TextLink>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
