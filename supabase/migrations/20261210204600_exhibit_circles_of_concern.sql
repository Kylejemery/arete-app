-- ============================================================
-- Garden: The Circles of Concern, Hierocles' circles, under Ethics.
--
-- The first native exhibit. Every other piece is a web_embed of an Academy
-- page, and this one would be too but for one thing: the visitor keeps their
-- circles in their own account, and an embed cannot reach the account. The
-- web app loads embeds in a sandboxed iframe with no origin, and the phone
-- loads them in a WebView that is not signed in. A native piece runs inside
-- the signed-in app, so it is drawn twice, once per app, under the key
-- 'circles-of-concern' in exhibits/registry.ts and web/src/exhibits/registry.ts.
--
-- Branch is ethics: the circles are oikeiosis carried outward, the doctrine
-- of what is one's own, and the instruction to draw them in is a practice.
--
-- The source is cited and not quoted. Hierocles survives here only in
-- Stobaeus, Anthology 4.84.23, and the public-domain translation (Thomas
-- Taylor, 1822) is not in the corpus, so no passage of his has been checked
-- word for word. source_passage stays empty until one has; the piece itself
-- quotes Epictetus, Discourses 2.10, and Marcus Aurelius, Meditations 6.44,
-- verbatim from George Long's translations in rag_corpus.
--
-- Enters as workshop, reachable at /garden/circles-of-concern and absent
-- from the index, because the phone builds already installed do not carry
-- the component and would list it with an "update the app" note. Flip it to
-- gallery once the update that carries it has reached the phone app:
--
--   update public.exhibits set status = 'gallery' where slug = 'circles-of-concern';
-- ============================================================

insert into public.exhibits
  (slug, title, summary, branch, thinkers, concepts, source_citation, source_passage,
   agora_prompt, kind, component_key, status, sort_order)
values
  (
    'circles-of-concern',
    'The Circles of Concern',
    $t$Hierocles drew each of us at the centre of widening circles, from our own mind out to the whole human race, and said the work is to keep drawing the circles in.$t$,
    'ethics',
    array['Hierocles', 'Epictetus', 'Marcus Aurelius'],
    array['oikeiosis', 'the circles', 'cosmopolitanism', 'appropriate action'],
    'Hierocles, in Stobaeus, Anthology 4.84.23',
    null,
    $t$Who stands in your outermost circle, and what would it take to treat them as kin?$t$,
    'native',
    'circles-of-concern',
    'workshop',
    20
  )
on conflict (slug) do nothing;
