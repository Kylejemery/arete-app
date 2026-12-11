-- Bring back the essay openings and closings that went dark when the
-- Plutarch's Morals note windows were deprecated
-- (20261211160000_deprecate_morals_endnotes.sql).
--
-- In this edition each essay's endnotes sit between the end of one essay and
-- the title of the next, so a 400 word window over the notes also held the
-- last lines of the essay before and the title and first lines of the one
-- after. Hiding those windows hid about 690 words of Plutarch.
--
-- This puts that prose back on the live window next to it, with no notes:
--   * an essay's last lines are appended to the live window before them
--     (the seam was checked: the deprecated window contains the old tail of
--     that window followed by these words);
--   * an essay's title and first lines are prepended to the live window after
--     them (the deprecated window contains these words followed by the old
--     head of that window).
-- The deprecated note windows stay deprecated. Nothing is deleted.
--
-- Why an edit in place and not new rows: chunk_index is unique per
-- (author, work, program_id) including deprecated rows, so a replacement row
-- cannot take the same place in reading order.
--
-- Embeddings: no new vectors were made (the only embedding model in the
-- pipeline is OpenAI's, which is not in use right now). The thirteen edited
-- windows keep the vector of their shorter text. That vector still describes
-- most of the window (75 to 99 percent of it), so they stay findable, but the restored
-- lines themselves only become directly searchable by meaning once
-- `academy/corpus-ingestion/reembed-stale.js` is run with an embedding key.
-- Keyword search already reads the new text.
--
-- To undo: for each row below, strip ' ' || piece from the end (append) or
-- piece || ' ' from the start (prepend) of chunk_text.
--
-- Restored, by hidden window:
--   #25  -> #24  close of the essay on the training of children
--   #26  -> #27  "ON LOVE TO ONE'S" (first words of the title)
--   #81  -> #82  CONJUGAL PRECEPTS, title, greeting and first sentence
--   #175 -> #176 HOW ONE MAY DISCERN A FLATTERER FROM A FRIEND, opening
--   #224 -> #223 close of How One May Discern a Flatterer from a Friend
--   #242 -> #241 close of the essay before On Talkativeness
--   #243 -> #244 ON TALKATIVENESS, title and opening
--   #270 -> #271 ON CURIOSITY, title and opening
--   #286 -> #287 ON SHYNESS, title and opening
--   #302 -> #301 close of On Shyness
--   #326 -> #325 close of the essay on restraining anger
--   #373 -> #374 ON THOSE WHO ARE PUNISHED BY THE DEITY LATE, title and opening
--   #411 -> #410 close of the vision of Thespesius

do $$
declare
  r record;
  k int;
  n int := 0;
begin
  for r in
    select * from (values
      (24, 'append', 'precepts would be',
       $p$perhaps a visionary scheme; but to attain to many, though it would need a happy disposition and much care, is a thing possible to human nature.[43]$p$),
      (27, 'prepend', 'OFFSPRING. Sec. I.',
       $p$ON LOVE TO ONE'S$p$),
      (82, 'prepend', 'Hippothorus,[154]',
       $p$CONJUGAL PRECEPTS. PLUTARCH SENDS GREETING TO POLLIANUS AND EURYDICE. After the customary marriage rites, by which, the Priestess of Demeter has united you together, I think that to make an appropriate discourse, and one that will chime in with the occasion, will be useful to you and agreeable to the law. For in music one of the tunes played on the flute is called$p$),
      (176, 'prepend', 'is noble rather than',
       $p$HOW ONE MAY DISCERN A FLATTERER FROM A FRIEND. Sec. I. Plato says,[348] Antiochus Philopappus, that all men pardon the man who acknowledges that he is excessively fond of himself, but that there is among many other defects this very grave one in self-love, that by it a man becomes incapable of being a just and impartial judge about himself, for love is blind in regard to the loved object, unless a person has learnt and accustomed himself to honour and pursue what$p$),
      (223, 'append', 'polish images which',
       $p$have been broken or chipped. But he that is broken and wounded by rebuke, if he is left sullen and swelling with rage and off his equilibrium, is henceforth hard to win back or talk over. And so people who reprove ought to be especially careful on this point, and not to leave them too soon, nor break off their conversation and intercourse with their acquaintances at the exasperating and painful stage.$p$),
      (241, 'append', 'let either our joy at',
       $p$their faults or our grief at their success be idle, but in either case we ought to reflect, how we may become better than them by avoiding their errors, and by imitating their virtues not come short of them.$p$),
      (244, 'prepend', 'ears. If then',
       $p$ON TALKATIVENESS.[541] Sec. I. Philosophy finds talkativeness a disease very difficult and hard to cure. For its remedy, conversation, requires hearers: but talkative people hear nobody, for they are ever prating. And the first evil this inability to keep silence produces is an inability to listen. It is a self-chosen deafness of people who, I take it, blame nature for giving us one tongue and two$p$),
      (271, 'prepend', 'can improve it and',
       $p$ON CURIOSITY.[608] Sec. I. If a house is dark, or has little air, is in an exposed position, or unhealthy, the best thing will probably be to leave it; but if one is attached to it from long residence in it, one$p$),
      (287, 'prepend', 'barren and injurious',
       $p$ON SHYNESS.[636] Sec. I. Some of the things that grow on the earth are in their nature wild and$p$),
      (301, 'append', 'for a very long time.',
       $p$For as travellers that have stumbled against a stone, or pilots that have been wrecked off a headland, if they remember these occurrences, not only dread and are on their guard continually on those spots, but also on all similar ones; so those that frequently remember the disgrace and injury that bashfulness brought them, and its sorrow and anguish, will in similar cases be on their guard against their weakness, and will not readily allow themselves to be subjugated by it again.$p$),
      (325, 'append', 'drunkenness or even',
       $p$without wine at all, offering as it were wineless offerings of honey.[709] Then I tried for a month or two, and so in time made some progress in forbearance by earnest resolve, and by keeping myself courteous and without anger and using fair language, purifying myself from evil words and absurd actions, and from passion which for a little unlovely pleasure pays us with great mental disturbance and the bitterest repentance. In consequence of all this my experience, and the assistance of the deity, has made me form the view, that courtesy and gentleness and kindliness are not so agreeable, and pleasant, and delightful, to any of those we live with as to ourselves, that have those qualities.[710]$p$),
      (374, 'prepend', 'Patrocleas was the first to speak.',
       $p$ON THOSE WHO ARE PUNISHED BY THE DEITY LATE. _A discussion between Patrocleas, Plutarch, Timon, and Olympicus._ Sec. I. When Epicurus had made these remarks, Quintus, and before any of us who were at the end of the porch[806] could reply, he went off abruptly. And we, marvelling somewhat at his rudeness, stood still silently but looked at one another, and then turned and pursued our walk as before. And$p$),
      (410, 'append', 'dread came upon',
       $p$him. For a woman, marvellous in appearance and size, took hold of him and said to him, "Come here that you may the better remember everything you have seen." And she was about to strike him with a red-hot iron pin, such as the encaustic painters use,[879] when another woman prevented her; and he was suddenly sucked up, as through[880] a pipe, by a strong and violent wind, and lit upon his own body, and woke up and found that he was close to his tomb.$p$)
    ) v(idx, mode, guard, piece)
  loop
    update rag_corpus c
       set chunk_text = case when r.mode = 'append'
                             then c.chunk_text || ' ' || r.piece
                             else r.piece || ' ' || c.chunk_text end
     where c.author = 'Plutarch'
       and c.work = 'Plutarch''s Morals'
       and c.program_id = 'stoicism-phd'
       and c.chunk_index = r.idx
       and not c.deprecated
       and strpos(c.chunk_text, r.piece) = 0
       and case when r.mode = 'append'
                then right(c.chunk_text, length(r.guard)) = r.guard
                else left(c.chunk_text, length(r.guard)) = r.guard end;
    get diagnostics k = row_count;
    if k <> 1 then
      raise exception 'Morals window % not updated (matched % rows)', r.idx, k;
    end if;
    n := n + k;
  end loop;
  if n <> 13 then
    raise exception 'expected 13 Morals windows, updated %', n;
  end if;
end $$;
