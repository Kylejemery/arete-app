'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  blockAuthor, deleteComment, GateDeclinedError, getAgoraViewer, getEssay, inviteCounselor, listAnswerCounselors, listComments,
  paragraphs, postComment, postCounselorComment, readingMinutes, relativeTime, removeCounselorAnswer, reportContent, shortDate,
  unpublishEssay, type AgoraComment, type AgoraEssay, type AgoraViewer, type AnswerCounselor, type ReportTarget,
} from '@/lib/agora';
import {
  ag, AcademyButton, Comment, CommentComposer, EmptyNote, fieldStyle, GoldRule, Kicker, ReportDialog, SubmissionNotice, TextLink,
} from '@/components/agora';
import { upgradeHref } from '@/lib/paywall';

export default function EssayPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [essay, setEssay] = useState<AgoraEssay | null>(null);
  const [comments, setComments] = useState<AgoraComment[]>([]);
  const [viewer, setViewer] = useState<AgoraViewer | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [counselorName, setCounselorName] = useState('');
  const [counselorText, setCounselorText] = useState('');
  const [showCounselor, setShowCounselor] = useState(false);
  const [roster, setRoster] = useState<AnswerCounselor[]>([]);
  const [inviteSlug, setInviteSlug] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [declined, setDeclined] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ target: ReportTarget; userId: string; name: string; what: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace(`/login?redirectTo=/agora/${id}`); return; }
      const [e, c, v] = await Promise.all([getEssay(id), listComments(id), getAgoraViewer()]);
      if (cancelled) return;
      setEssay(e); setComments(c); setViewer(v); setLoading(false);
      if (v?.isEditor) {
        listAnswerCounselors().then(r => { if (!cancelled) { setRoster(r); setInviteSlug(s => s || r[0]?.slug || ''); } }).catch(() => {});
      }
    })();
    return () => { cancelled = true; };
  }, [id, router]);

  const invite = async (opts: { force?: boolean; override?: boolean } = {}) => {
    if (!essay || !inviteSlug || inviting) return;
    setInviting(true); setError(null); setDeclined(null);
    try {
      const updated = await inviteCounselor(essay.id, inviteSlug, opts);
      setEssay(updated); setShowInvite(false);
    } catch (err) {
      if (err instanceof GateDeclinedError) setDeclined(err.reason);
      else setError(err instanceof Error ? err.message : 'The counselor could not be reached.');
    } finally { setInviting(false); }
  };

  const removeAnswer = async () => {
    if (!essay || !confirm(`Remove ${essay.counselor_name}'s answer?`)) return;
    try { setEssay(await removeCounselorAnswer(essay.id)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not remove the answer.'); }
  };

  const post = async () => {
    if (!draft.trim() || busy) return;
    setBusy(true); setError(null);
    try {
      const c = await postComment(id, draft);
      setComments(prev => [...prev, c]);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The comment did not post.');
    } finally { setBusy(false); }
  };

  const postAsCounselor = async () => {
    if (!counselorName.trim() || !counselorText.trim() || busy) return;
    setBusy(true); setError(null);
    try {
      const c = await postCounselorComment(id, counselorName, counselorText);
      setComments(prev => [...prev, c]);
      setCounselorText(''); setShowCounselor(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The answer did not post.');
    } finally { setBusy(false); }
  };

  const remove = async (cid: string) => {
    if (!confirm('Remove this comment?')) return;
    try {
      await deleteComment(cid);
      setComments(prev => prev.filter(c => c.id !== cid));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the comment.');
    }
  };

  // Block someone: their essays and comments stop appearing for this reader
  // (the database hides them). Blocking the essay's author leaves the essay.
  const block = async (userId: string, name: string) => {
    if (!confirm(`Block ${name}? You will no longer see their essays or comments in the Agora. They are not told. You can unblock them from the Agora page.`)) return;
    setError(null);
    try {
      await blockAuthor(userId);
      if (essay?.author_id === userId) { router.push('/agora'); return; }
      setComments(prev => prev.filter(c => c.user_id !== userId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not block them.');
    }
  };

  const unpublish = async () => {
    if (!essay || !confirm('Take this essay down? It returns to a draft.')) return;
    try { await unpublishEssay(essay.id); router.push('/agora'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not unpublish.'); }
  };

  if (loading) return <div style={{ padding: 48, color: ag.muted, fontFamily: ag.ui }}>Loading</div>;

  if (!essay) {
    return (
      <div style={{ padding: '56px 24px' }}>
        <TextLink onClick={() => router.push('/agora')}>&larr; The Agora</TextLink>
        <div style={{ marginTop: 28 }}><EmptyNote>This essay is not in the Agora.</EmptyNote></div>
      </div>
    );
  }

  const own = viewer?.userId === essay.author_id;
  const published = essay.status === 'published';

  return (
    <div style={{ padding: '48px 24px 72px', maxWidth: 760, margin: '0 auto' }}>
      <div style={{ marginBottom: 28 }}><TextLink onClick={() => router.push('/agora')}>&larr; The Agora</TextLink></div>

      {!published && (
        <SubmissionNotice
          state={essay.status}
          note={essay.status === 'returned' && essay.editor_note ? essay.editor_note : undefined}
          style={{ marginBottom: 28, maxWidth: 600 }}
        />
      )}

      <Kicker>{essay.tags.length ? essay.tags.join(' · ') : essay.is_editorial ? 'From the editor' : 'Essay'}</Kicker>
      <h1 style={{ fontFamily: ag.serif, fontSize: 42, fontWeight: 400, color: ag.text, lineHeight: 1.15, margin: '10px 0 0' }}>
        {essay.title}
      </h1>
      <div style={{ fontSize: 13, color: ag.gold, letterSpacing: '0.3px', marginTop: 14, fontFamily: ag.ui }}>
        {essay.author_name}
        <span style={{ color: ag.muted }}> · {shortDate(essay.published_at ?? essay.created_at)} · {readingMinutes(essay.body)} min</span>
      </div>
      {viewer && !own && !viewer.isEditor && published && (
        <div style={{ display: 'flex', gap: 18, marginTop: 10, fontSize: 11, fontFamily: ag.ui }}>
          <span role="button" style={{ color: ag.faint, cursor: 'pointer', letterSpacing: '0.1em', textTransform: 'uppercase' }}
            onClick={() => setReporting({ target: { essayId: essay.id }, userId: essay.author_id, name: essay.author_name, what: 'essay' })}>
            Report
          </span>
          {!essay.is_editorial && (
            <span role="button" style={{ color: ag.faint, cursor: 'pointer', letterSpacing: '0.1em', textTransform: 'uppercase' }}
              onClick={() => block(essay.author_id, essay.author_name)}>
              Block {essay.author_name}
            </span>
          )}
        </div>
      )}
      <GoldRule />

      <div style={{ fontSize: 18, lineHeight: 1.8, color: ag.body, maxWidth: 640, fontFamily: ag.ui }}>
        {paragraphs(essay.body).map((p, i) => <p key={i} style={{ margin: '0 0 22px', whiteSpace: 'pre-wrap' }}>{p}</p>)}
      </div>

      {essay.counselor_name && essay.counselor_answer && (
        <div style={{ borderLeft: `3px solid ${ag.gold}`, paddingLeft: 20, margin: '32px 0 0', maxWidth: 640 }}>
          <Kicker>{essay.counselor_name} was invited to answer</Kicker>
          <div style={{ fontFamily: ag.serif, fontSize: 20, fontStyle: 'italic', lineHeight: 1.55, color: ag.text, marginTop: 10, whiteSpace: 'pre-wrap' }}>
            {essay.counselor_answer}
          </div>
          {essay.counselor_sources && essay.counselor_sources.length > 0 && (
            <div style={{ fontSize: 12, color: ag.muted, marginTop: 14, fontFamily: ag.ui, lineHeight: 1.6 }}>
              Read with: {Array.from(new Set(essay.counselor_sources.map(src => `${src.author}, ${src.title}`))).join(' · ')}
            </div>
          )}
        </div>
      )}

      {(own || viewer?.isEditor) && (
        <div style={{ display: 'flex', gap: 22, marginTop: 32, flexWrap: 'wrap' }}>
          {(!published || viewer?.isEditor) && (
            <TextLink onClick={() => router.push(`/agora/submit?id=${essay.id}`)}>Edit</TextLink>
          )}
          {viewer?.isEditor && published && <TextLink onClick={unpublish}>Unpublish</TextLink>}
          {viewer?.isEditor && published && (
            <TextLink onClick={() => { setShowInvite(s => !s); setDeclined(null); }}>
              {essay.counselor_answer ? `Ask ${essay.counselor_name} again` : 'Invite a counselor to answer'}
            </TextLink>
          )}
          {viewer?.isEditor && published && essay.counselor_answer && (
            <TextLink onClick={removeAnswer} style={{ color: ag.muted }}>Remove answer</TextLink>
          )}
          {viewer?.isEditor && published && (
            <TextLink onClick={() => setShowCounselor(s => !s)} style={{ color: ag.muted }}>Comment as a counselor</TextLink>
          )}
        </div>
      )}

      {showInvite && viewer?.isEditor && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 20, maxWidth: 600, padding: 18, background: ag.card, border: `1px solid ${ag.border}`, borderRadius: 2 }}>
          <Kicker>Invite a counselor</Kicker>
          <p style={{ fontSize: 13, color: ag.muted, margin: 0, lineHeight: 1.6, fontFamily: ag.ui }}>
            The essay is screened, grounded in the Library, and answered in the counselor&apos;s voice. Counselors the Library holds answer from their own works; the rest hear the tradition.
          </p>
          <select value={inviteSlug} onChange={e => setInviteSlug(e.target.value)} style={{ ...fieldStyle, cursor: 'pointer' }}>
            {roster.map(c => (
              <option key={c.slug} value={c.slug}>{c.name}{c.grounded ? ' · grounded' : ''}</option>
            ))}
          </select>
          {declined ? (
            <div style={{ fontSize: 13, color: ag.body, lineHeight: 1.6, fontFamily: ag.ui }}>
              The safety gate declined this essay: {declined}
              <div style={{ marginTop: 10 }}>
                <AcademyButton variant="outline" disabled={inviting} onClick={() => invite({ force: true, override: true })}>Invite anyway</AcademyButton>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <AcademyButton disabled={inviting || !inviteSlug} onClick={() => invite({ force: true })}>
                {inviting ? 'Considering' : 'Ask for an answer'}
              </AcademyButton>
              {inviting && <span style={{ fontSize: 13, fontStyle: 'italic', color: ag.muted, fontFamily: ag.serif }}>
                {roster.find(c => c.slug === inviteSlug)?.name ?? 'The counselor'} is considering...
              </span>}
            </div>
          )}
        </div>
      )}

      {error && viewer?.isEditor && <p style={{ color: '#f87171', fontSize: 13, marginTop: 12, fontFamily: ag.ui }}>{error}</p>}

      {showCounselor && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20, maxWidth: 600 }}>
          <input value={counselorName} onChange={e => setCounselorName(e.target.value)} placeholder="Seneca" style={fieldStyle} />
          <textarea value={counselorText} onChange={e => setCounselorText(e.target.value)} rows={4}
            placeholder="In the counselor's voice." style={{ ...fieldStyle, resize: 'vertical', lineHeight: 1.6 }} />
          <div><AcademyButton onClick={postAsCounselor} disabled={busy}>Post the answer</AcademyButton></div>
        </div>
      )}

      {published && (
        <>
          <div style={{ height: 1, background: ag.border, margin: '44px 0 28px', maxWidth: 640 }} />
          <Kicker style={{ marginBottom: 22 }}>{comments.length === 1 ? '1 comment' : `${comments.length} comments`}</Kicker>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24, marginBottom: 32, maxWidth: 600 }}>
            {comments.length === 0 && <EmptyNote>No one has answered yet.</EmptyNote>}
            {comments.map(c => (
              <Comment key={c.id} author={c.author_name} time={relativeTime(c.created_at)} counselor={c.is_counselor}
                onRemove={c.user_id === viewer?.userId || viewer?.isEditor ? () => remove(c.id) : undefined}
                onReport={viewer && !viewer.isEditor && c.user_id !== viewer.userId && !c.is_counselor
                  ? () => setReporting({ target: { commentId: c.id }, userId: c.user_id, name: c.author_name, what: 'comment' }) : undefined}
                onBlock={viewer && !viewer.isEditor && c.user_id !== viewer.userId && !c.is_counselor
                  ? () => block(c.user_id, c.author_name) : undefined}>
                {c.body}
              </Comment>
            ))}
          </div>
          <div style={{ maxWidth: 600 }}>
            <CommentComposer
              locked={!viewer?.canWrite}
              onUnlock={() => router.push(upgradeHref('agora_comment'))}
              value={draft} onChange={setDraft} onSubmit={post} busy={busy}
            />
            {error && !viewer?.isEditor && <p style={{ color: '#f87171', fontSize: 13, marginTop: 10, fontFamily: ag.ui }}>{error}</p>}
          </div>
        </>
      )}

      <ReportDialog
        open={!!reporting}
        title={reporting?.what === 'comment' ? 'Report this comment' : 'Report this essay'}
        authorName={reporting?.name}
        onClose={() => setReporting(null)}
        onSubmit={(reason, details) => reportContent(reporting!.target, reason, details)}
        onBlock={reporting && !(reporting.what === 'essay' && essay.is_editorial)
          ? () => { const r = reporting; void block(r.userId, r.name); } : undefined}
      />
    </div>
  );
}
