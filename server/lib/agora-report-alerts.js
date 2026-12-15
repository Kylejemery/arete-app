'use strict';
// Agora report alerts.
//
// Readers report an essay or a comment straight into agora_reports from the
// phone or the web (supabase/migrations/20261207151351_agora_report_block.sql),
// so no server request sees a report arrive. This sweep runs inside the API
// server every two minutes: it finds reports with no alerted_at, claims each
// one by stamping alerted_at where it is still NULL, then emails the editor
// and pushes to every editor's phone (profiles.is_admin).
//
// Email is the record: it carries the reason, who wrote it, the title and an
// excerpt, with a link to the review desk. Push is the nudge: it names only
// the kind of thing and the reason, because a lock screen is not the place
// for someone's reported words.
//
// Claim first, send second: if a send fails the report still shows on the
// review desk and in the nightly audit, which is better than an alert loop.
// No model calls, so no API cost.

const REASON_LABELS = {
  spam: 'Spam',
  harassment: 'Harassment',
  hate: 'Hate',
  sexual: 'Sexual content',
  violence: 'Violence',
  self_harm: 'Self-harm',
  other: 'Something else',
};

const SWEEP_MS = 2 * 60 * 1000;
const BATCH = 20;

function reasonLabel(reason) {
  return REASON_LABELS[reason] || String(reason || 'Unknown');
}

function targetNoun(report) {
  return report.target === 'comment' ? 'comment' : 'essay';
}

function buildAlertEmail(report, { reviewUrl }) {
  const noun = targetNoun(report);
  const reason = reasonLabel(report.reason);
  const who = report.reported_name || 'someone';
  const title = report.essay_title || '(untitled)';
  const lines = [
    `A reader reported ${noun === 'comment' ? 'a comment' : 'an essay'} in the Agora.`,
    '',
    `Reason: ${reason}`,
    `Written by: ${who}`,
    noun === 'comment' ? `On the essay: ${title}` : `Essay: ${title}`,
  ];
  if (report.details) lines.push('', 'What the reader said:', report.details);
  if (report.excerpt) {
    const excerpt = report.excerpt.length > 600 ? `${report.excerpt.slice(0, 600)}…` : report.excerpt;
    lines.push('', `The ${noun} as reported:`, excerpt);
  }
  lines.push('', `Review it: ${reviewUrl}`, '', `Report ${report.id}`);
  return {
    subject: `[Arete] Agora ${noun} reported: ${reason}`,
    text: lines.join('\n'),
  };
}

function buildAlertPush(report) {
  const noun = targetNoun(report);
  return {
    title: 'Agora report',
    body: `A reader reported ${noun === 'comment' ? 'a comment' : 'an essay'}: ${reasonLabel(report.reason)}. It's on the review desk.`,
    data: { type: 'agora_report', route: '/agora/review', report_id: report.id },
  };
}

async function editorPushTokens(supabase) {
  const { data: admins, error } = await supabase.from('profiles').select('id').eq('is_admin', true);
  if (error || !admins?.length) return [];
  const { data: settings } = await supabase
    .from('user_settings')
    .select('user_id, expo_push_token')
    .in('user_id', admins.map(a => a.id));
  return (settings || []).map(s => s.expo_push_token).filter(Boolean);
}

/**
 * One sweep. Returns { found, alerted, emailed, pushed }.
 * deps: { supabase, resend, fromEmail, toEmail, reviewUrl, expo, isExpoPushToken, now }
 */
async function sweepAgoraReports(deps) {
  const { supabase, resend, fromEmail, toEmail, reviewUrl, expo, isExpoPushToken } = deps;
  const now = deps.now || (() => new Date());
  const result = { found: 0, alerted: 0, emailed: 0, pushed: 0 };

  const { data: pending, error } = await supabase
    .from('agora_reports')
    .select('id, target, reason, details, reported_name, essay_title, excerpt, created_at')
    .is('alerted_at', null)
    .order('created_at', { ascending: true })
    .limit(BATCH);
  if (error) throw new Error(`agora_reports read failed: ${error.message}`);
  result.found = pending?.length || 0;
  if (!result.found) return result;

  let tokens = null;
  for (const report of pending) {
    const { data: claimed, error: claimError } = await supabase
      .from('agora_reports')
      .update({ alerted_at: now().toISOString() })
      .eq('id', report.id)
      .is('alerted_at', null)
      .select('id');
    if (claimError || !claimed?.length) continue; // another server took it
    result.alerted++;

    if (resend && toEmail) {
      const email = buildAlertEmail(report, { reviewUrl });
      try {
        await resend.emails.send({ from: fromEmail, to: toEmail, subject: email.subject, text: email.text });
        result.emailed++;
      } catch (err) {
        console.error('[agora-alerts] email failed:', err?.message || err);
      }
    }

    if (expo) {
      if (tokens === null) tokens = (await editorPushTokens(supabase)).filter(t => isExpoPushToken(t));
      if (tokens.length) {
        const push = buildAlertPush(report);
        try {
          await expo.sendPushNotificationsAsync(tokens.map(to => ({ to, sound: 'default', ...push })));
          result.pushed++;
        } catch (err) {
          console.error('[agora-alerts] push failed:', err?.message || err);
        }
      }
    }
  }
  return result;
}

/** Start the sweep on a timer. Returns a stop function. */
function startAgoraReportAlerts(deps, { intervalMs = SWEEP_MS } = {}) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await sweepAgoraReports(deps);
      if (r.alerted) console.log(`[agora-alerts] alerted ${r.alerted} report(s): ${r.emailed} email, ${r.pushed} push`);
    } catch (err) {
      console.error('[agora-alerts] sweep failed:', err?.message || err);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  setTimeout(tick, 15 * 1000).unref?.();
  return () => clearInterval(timer);
}

module.exports = {
  buildAlertEmail,
  buildAlertPush,
  reasonLabel,
  sweepAgoraReports,
  startAgoraReportAlerts,
  SWEEP_MS,
};
