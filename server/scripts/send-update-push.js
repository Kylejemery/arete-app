// One-off: ask members still on an old iOS build to update from the App Store.
//
// December 2026 run: build 107 (1.4.5) is live in the store, but members on
// build 101 (1.4.3) can't load main's over-the-air updates, so they miss the
// native Academy, book notes, the reading streak and the 2027 Arete card.
// Wording and audience approved by Kyle on 2026-12-08.
//
// (September 2026 run: build 94 to 101, same script, wording since replaced.)
//
// Recipients: every account with a push token that is not admin or internal
// and whose profiles.last_app_build is exactly TARGET_BUILD. Build 101 reports
// its build number, so members whose build is unknown are left out. There are
// no Android builds, so every push token is an iPhone. Duplicate tokens are
// sent once.
//
// Dry run by default: prints the count and the recipients' emails, sends
// nothing. Sending needs --send and a network that can reach exp.host.
//
//   cd server
//   node scripts/send-update-push.js           # dry run
//   node scripts/send-update-push.js --send    # send once
//
// Run --send once only. A chunk that errors is reported, not retried.
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server/.env).
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { Expo } = require('expo-server-sdk');

const TARGET_BUILD = 101;
const CURRENT_BUILD = 107;
const TITLE = 'A new Arete is ready';
const BODY = 'Kyle here. The new version of Arete is in the App Store. It brings Academy courses into the app, book notes, a daily reading streak and your 2027 Arete card. Update to get them.';
// No route: a tap just opens the app, where build 101 also shows the
// "new version" screen once its over-the-air prompt has loaded.
const DATA = { type: 'update_available', current_build: CURRENT_BUILD };

async function main() {
  const send = process.argv.includes('--send');
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const { data: settings, error: sErr } = await supabase
    .from('user_settings')
    .select('user_id, expo_push_token')
    .not('expo_push_token', 'is', null);
  if (sErr) throw new Error(`user_settings: ${sErr.message}`);

  const ids = settings.map(s => s.user_id);
  const { data: profiles, error: pErr } = await supabase
    .from('profiles')
    .select('id, email, is_admin, is_internal, last_app_build')
    .in('id', ids);
  if (pErr) throw new Error(`profiles: ${pErr.message}`);

  const profileById = new Map(profiles.map(p => [p.id, p]));
  const seenTokens = new Set();
  const recipients = [];
  for (const s of settings) {
    const p = profileById.get(s.user_id);
    if (!p || p.is_admin || p.is_internal) continue;
    if (p.last_app_build !== TARGET_BUILD) continue;
    if (!Expo.isExpoPushToken(s.expo_push_token) || seenTokens.has(s.expo_push_token)) continue;
    seenTokens.add(s.expo_push_token);
    recipients.push({ email: p.email, token: s.expo_push_token });
  }

  recipients.sort((a, b) => String(a.email).localeCompare(String(b.email)));
  console.log(`${recipients.length} recipient(s):`);
  for (const r of recipients) console.log(`  ${r.email}`);
  if (!send) {
    console.log('\nDry run. Nothing sent. Add --send to send.');
    return;
  }

  const expo = new Expo();
  const messages = recipients.map(r => ({ to: r.token, title: TITLE, body: BODY, data: DATA, sound: 'default' }));
  let ok = 0;
  const failed = [];
  // Sent once. A chunk that errors is reported, not retried: a retry after an
  // ambiguous failure could deliver the same notice twice.
  for (const chunk of expo.chunkPushNotifications(messages)) {
    try {
      const tickets = await expo.sendPushNotificationsAsync(chunk);
      tickets.forEach((t, i) => {
        if (t.status === 'ok') ok++;
        else failed.push({ email: recipients[messages.indexOf(chunk[i])].email, error: t.details?.error || t.message });
      });
    } catch (err) {
      for (const m of chunk) failed.push({ email: recipients[messages.indexOf(m)].email, error: err.message });
    }
  }
  console.log(`\nSent: ${ok} accepted by Expo, ${failed.length} failed.`);
  for (const f of failed) console.log(`  ${f.email}: ${f.error}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
