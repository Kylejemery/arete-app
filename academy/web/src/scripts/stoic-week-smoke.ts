// Unit checks for "How Stoic is your week?" (lib/stoic-week).
// Run: npx tsx src/scripts/stoic-week-smoke.ts

import { QUESTIONS, FREE_QUESTIONS, DISCIPLINES, type Question } from '../lib/stoic-week/questions'
import { score, isComplete, showOrder, answerOrder, questionsFor, type Responses, type Version } from '../lib/stoic-week/scoring'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PROFILES, TAG_LINES, COLD_NOTE, practicesFor, freePractice } from '../lib/stoic-week/results'
import { ALL_SCENES, ACTIVE } from '../lib/stoic-week/bank'
import { planTake, drawTake, extendTake, nextStages, stageOf, stagesOf, harderThan, itemsOf, MIX, type PastTake } from '../lib/stoic-week/draw'

let pass = 0
let fail = 0
function check(name: string, ok: unknown, detail?: unknown) {
  if (ok) pass++
  else {
    fail++
    console.log(`FAIL ${name}`, detail ?? '')
  }
}

const byPoints = (q: Question, p: number) => q.answers.find(a => a.points === p)!.id
function all(version: Version, p: number | ((q: Question) => number)): Responses {
  const r: Responses = {}
  for (const q of questionsFor(version)) r[q.n] = byPoints(q, typeof p === 'number' ? p : p(q))
  return r
}

// 1. The question set matches the doc.
check('27 questions', QUESTIONS.length === 27)
check('numbered 1 to 27', QUESTIONS.every((q, i) => q.n === i + 1))
for (const d of DISCIPLINES) {
  check(`9 ${d}`, QUESTIONS.filter(q => q.discipline === d).length === 9)
  check(`6 free ${d}`, FREE_QUESTIONS.filter(q => q.discipline === d).length === 6)
}
check('free 18 are the picked ones',
  FREE_QUESTIONS.map(q => q.n).join(',') === '1,3,4,5,6,9,10,13,14,15,16,18,19,21,22,23,24,27',
  FREE_QUESTIONS.map(q => q.n))
check('only 7 and 12 can be skipped', QUESTIONS.filter(q => q.canSkip).map(q => q.n).join(',') === '7,12')
for (const q of QUESTIONS) {
  check(`q${q.n} has 3,2,1,0`, q.answers.map(a => a.points).join('') === '3210')
  check(`q${q.n} tags below 3`, q.answers.every(a => (a.points === 3) === !a.tag))
  for (const a of q.answers) {
    check(`q${q.n} no giveaway words`, !/\b(stoic|virtue|indifferent)/i.test(a.text), a.text)
  }
}
const virtues = (qs: Question[], v: string) => qs.filter(q => q.virtue === v).length
check('virtues in all 27: W8 J6 C7 M6', [virtues(QUESTIONS, 'wisdom'), virtues(QUESTIONS, 'justice'), virtues(QUESTIONS, 'courage'), virtues(QUESTIONS, 'moderation')].join() === '8,6,7,6')
check('virtues in the free 18: W5 J4 C5 M4', [virtues(FREE_QUESTIONS, 'wisdom'), virtues(FREE_QUESTIONS, 'justice'), virtues(FREE_QUESTIONS, 'courage'), virtues(FREE_QUESTIONS, 'moderation')].join() === '5,4,5,4')
check('tag C in 1,5,6,7,9,15', QUESTIONS.filter(q => q.answers.some(a => a.tag === 'C')).map(q => q.n).join(',') === '1,5,6,7,9,15')

// 2. No dashes anywhere in user facing copy.
const copy: string[] = []
for (const q of QUESTIONS) copy.push(q.title, q.scene, ...q.answers.map(a => a.text))
for (const p of Object.values(PROFILES)) copy.push(p.heading, p.body, p.cabinetQuestion, ...p.practices.flatMap(x => [x.name, x.text, x.reading, x.quote?.text ?? '']))
for (const t of Object.values(TAG_LINES)) copy.push(t.line)
copy.push(COLD_NOTE.text)
for (const s of copy) check('no dashes', !/[–—]| - /.test(s), s)

// 2b. Every quote is George Long's wording, checked against the Perseus TEI
// committed for the corpus (data/raw/epictetus-enchiridion-long-1890), and
// each sits under the chapter it cites. Run from academy/web.
{
  const tei = readFileSync(resolve(process.cwd(), '../../data/raw/epictetus-enchiridion-long-1890/tlg0557.tlg002.perseus-eng3.xml'), 'utf8')
  const chapters = new Map<string, string>()
  for (const m of tei.slice(tei.indexOf('<body')).matchAll(/<div[^>]*subtype="chapter"[^>]*n="(\d+)"[^>]*>([\s\S]*?)<\/div>/g)) {
    const text = m[2].replace(/<note[\s\S]*?<\/note>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;:?!])/g, '$1')
    chapters.set(m[1], text.toLowerCase())
  }
  check('Long TEI has 53 chapters', chapters.size === 53, chapters.size)
  const quoted = new Set<string>()
  const practices = Object.values(PROFILES).flatMap(p => p.practices)
  for (const tag of ['D3', 'A4'] as const) practices.push(...practicesFor(tag === 'D3' ? 'desire' : 'action', tag))
  for (const p of practices) {
    if (!p.quote || quoted.has(p.name)) continue
    quoted.add(p.name)
    const chapter = chapters.get(p.quote.chapter.split('.')[0]) ?? ''
    for (const piece of p.quote.text.split(' … ')) {
      const words = piece.replace(/[.;:,]$/, '').toLowerCase()
      check(`${p.name}: Long's words in chapter ${p.quote.chapter}`, chapter.includes(words), piece)
    }
    check(`${p.name}: the reading names the quoted chapter`, p.reading.includes(`Enchiridion ${p.quote.chapter}`) || p.reading.includes(`and ${p.quote.chapter}`), p.reading)
  }
  check('seven practices quote Long', quoted.size === 7, [...quoted])
  for (const d of ['desire', 'action', 'assent', 'steady'] as const) check(`free ${d} practice has a quote`, !!freePractice(d).quote)
}

// 3. Scoring.
const top = score('full', all('full', 3))
check('all trained: 100', top.overall === 100 && top.band === 'Well trained', top)
check('all trained: even, steady profile', top.weakest === null && top.profile === 'steady')
check('all trained: no tag', top.topTag === null && !top.coldFlag)

const bottom = score('free', all('free', 0))
check('all zero: 0, Starting out', bottom.overall === 0 && bottom.band === 'Starting out')
check('all zero: tie goes to desire', bottom.weakest === 'desire')
check('all zero free: cold flag (C in 1,5,6,9,15 at 0? only where C is the 0 answer)', bottom.coldFlag === ((bottom.tagCounts.C ?? 0) >= 3), bottom.tagCounts)

// Free bands in points: 7 of 18 is Starting out, 8 Practicing, 12 Steady, 16 Well trained.
function freeWithDisciplinePoints(target: number): Responses {
  // Every discipline gets `target` points out of 18.
  const r: Responses = {}
  for (const d of DISCIPLINES) {
    let left = target
    for (const q of FREE_QUESTIONS.filter(x => x.discipline === d)) {
      const p = Math.min(3, left)
      left -= p
      r[q.n] = byPoints(q, p)
    }
  }
  return r
}
check('7 of 18 is Starting out', score('free', freeWithDisciplinePoints(7)).band === 'Starting out')
check('8 of 18 is Practicing', score('free', freeWithDisciplinePoints(8)).band === 'Practicing')
check('11 of 18 is Practicing', score('free', freeWithDisciplinePoints(11)).band === 'Practicing')
check('12 of 18 is Steady', score('free', freeWithDisciplinePoints(12)).band === 'Steady')
check('15 of 18 is Steady', score('free', freeWithDisciplinePoints(15)).band === 'Steady')
check('16 of 18 is Well trained', score('free', freeWithDisciplinePoints(16)).band === 'Well trained')

// Even profile: within 2 points is even (at 65 or more), 3 points is not.
{
  const r = freeWithDisciplinePoints(15)
  // Desire down 2 points: 13 of 18.
  const d1 = FREE_QUESTIONS.find(q => q.n === 1)!
  r[1] = byPoints(d1, 1)
  const s = score('free', r)
  check('2 point spread is even', s.weakest === null && s.profile === 'steady', s.pct)
  r[1] = byPoints(d1, 0)
  const s2 = score('free', r)
  check('3 point spread names desire', s2.weakest === 'desire', s2.pct)
}

// Weakest discipline and its profile.
{
  const s = score('full', all('full', q => (q.discipline === 'action' ? 1 : 3)))
  check('action weakest', s.weakest === 'action' && s.profile === 'action')
  check('action answers give a tag', s.topTag !== null, s.tagCounts)
}

// Skips: a skipped question drops out of its discipline's total.
{
  const r = all('full', 3)
  r[7] = 'skip'
  r[12] = 'skip'
  const s = score('full', r)
  check('skips keep 100', s.pct.desire === 100 && s.pct.action === 100)
  check('skips shrink the max', s.points.desire.max === 24 && s.points.action.max === 24)
  check('skip complete in full', isComplete('full', r))
  let threw = false
  try { score('free', { ...all('free', 3), 1: 'skip' }) } catch { threw = true }
  check('free cannot skip', threw)
}

// Cold flag at three C answers.
{
  const r = all('full', 3)
  let n = 0
  for (const q of QUESTIONS) {
    const c = q.answers.find(a => a.tag === 'C')
    if (c && n < 3) { r[q.n] = c.id; n++ }
  }
  check('three C answers raise the flag', score('full', r).coldFlag)
}

// Virtue line: lowest named only 15 or more below the highest.
{
  const s = score('full', all('full', q => (q.virtue === 'justice' ? 2 : 3)))
  check('justice 67 vs 100 is named', s.weakVirtue === 'justice', s.virtuePct)
  check('even virtues name none', top.weakVirtue === null)
}

// 4. Practices.
check('free practice for desire is the morning sort', freePractice('desire').name === 'Morning sort')
check('free practices are all PHIL 701', (['desire', 'action', 'assent', 'steady'] as const).every(p => freePractice(p).lesson?.free))
check('D3 swaps the third desire practice', practicesFor('desire', 'D3')[2].reading.includes('12.4'))
check('A4 swaps the third action practice', practicesFor('action', 'A4')[2].reading.includes('2.1'))
check('S2 extends the evening review', practicesFor('assent', 'S2')[2].text.includes('personally'))

// 5. Showing order is mixed, stable, and complete.
{
  const order = showOrder(QUESTIONS, 42)
  check('order keeps every question', order.length === 27 && new Set(order.map(q => q.n)).size === 27)
  check('order is stable for a seed', showOrder(QUESTIONS, 42).map(q => q.n).join() === order.map(q => q.n).join())
  let runs = 0
  for (let i = 2; i < order.length; i++) if (order[i].discipline === order[i - 1].discipline && order[i].discipline === order[i - 2].discipline) runs++
  check('no three in a row from one discipline', runs === 0, order.map(q => q.discipline[0]).join(''))
  const shown = answerOrder(QUESTIONS[0], 42)
  check('answers all shown', shown.length === 4 && new Set(shown.map(a => a.id)).size === 4)
}

// 6. The scenario bank (scenes 28 to 63).
const BANK = ALL_SCENES.filter(q => q.n > 27)
check('36 bank scenes', BANK.length === 36)
check('numbered 1 to 63 with no gaps', ALL_SCENES.every((q, i) => q.n === i + 1))
check('classic levels: 7, 11, 17, 26 are level 2', QUESTIONS.filter(q => q.level !== 1).map(q => `${q.n}:${q.level}`).join() === '7:2,11:2,17:2,26:2')
for (const d of DISCIPLINES) {
  for (const level of [1, 2, 3]) {
    check(`bank ${d} level ${level}: 4 scenes`, BANK.filter(q => q.discipline === d && q.level === level).length === 4)
  }
}
check('bank scenes are not in the free 18', BANK.every(q => !q.free))
check('bank can skip 39, 46, 48', BANK.filter(q => q.canSkip).map(q => q.n).join() === '39,46,48')
for (const q of BANK) {
  check(`q${q.n} has 3,2,1,0`, q.answers.map(a => a.points).join('') === '3210')
  check(`q${q.n} tags below 3`, q.answers.every(a => (a.points === 3) === !a.tag))
  check(`q${q.n} has a source`, q.source.length > 0)
  for (const a of q.answers) check(`q${q.n} no giveaway words`, !/\b(stoic|virtue|indifferent)/i.test(a.text), a.text)
  for (const t of [q.title, q.scene, ...q.answers.map(a => a.text)]) check(`q${q.n} no dashes`, !/[–—-]/.test(t), t)
}
{
  // The best answer should not give itself away by length.
  const longest = BANK.filter(q => q.answers[0].text.length === Math.max(...q.answers.map(a => a.text.length))).length
  check('best answer is not always the longest', longest < BANK.length * 0.75, `${longest} of ${BANK.length}`)
  // Every level 3 scene has a tempting wrong answer: C, or one that sounds principled, worth 1 or 2.
  check('every bank discipline has hard cases with a C answer', DISCIPLINES.every(d => BANK.some(q => q.discipline === d && q.level === 3 && q.answers.some(a => a.tag === 'C'))))
}

// 7. Drawing takes.
const take = (qs: { n: number }[]) => qs.map(q => q.n)
const pastOf = (items: number[], pct: number): PastTake => ({ items, pct: { desire: pct, action: pct, assent: pct } })
check('first free take is the classic 18', take(planTake('free', [], 1)).join() === take(FREE_QUESTIONS).join())
check('first full take is the classic 27', take(planTake('full', [], 1)).join() === take(QUESTIONS).join())
check('classic sets read as stage 1', DISCIPLINES.every(d => stageOf(take(QUESTIONS), d) === 1 && stageOf(take(FREE_QUESTIONS), d) === 1))
for (const version of ['free', 'full'] as const) {
  for (const stage of [1, 2, 3] as const) {
    for (const seed of [1, 7, 99]) {
      const stages = { desire: stage, action: stage, assent: stage }
      const t = drawTake(version, stages, [], seed)
      const per = version === 'free' ? 6 : 9
      check(`${version} stage ${stage}: ${per * 3} scenes, no repeats`, t.length === per * 3 && new Set(take(t)).size === per * 3)
      for (const d of DISCIPLINES) {
        const qs = t.filter(q => q.discipline === d)
        const mix = [1, 2, 3].map(l => qs.filter(q => q.level === l).length).join()
        check(`${version} stage ${stage} ${d}: mix ${MIX[version][stage].join()}`, mix === MIX[version][stage].join(), mix)
        check(`${version} stage ${stage} ${d}: reads back as stage ${stage}`, stageOf(take(t), d) === stage)
      }
      if (version === 'free') check('free draws never need a skip', t.every(q => !q.canSkip))
      check('draws use active scenes', t.every(q => ACTIVE.includes(q)))
      check('a draw is stable for its seed', take(drawTake(version, stages, [], seed)).join() === take(t).join())
      const r: Responses = {}
      for (const q of t) r[q.n] = byPoints(q, 3)
      check(`${version} stage ${stage}: complete and scores 100`, isComplete(version, r, t) && score(version, r, t).overall === 100)
    }
  }
}
{
  // Stages move up at 65, down under 40, and stay put between.
  const classic = take(QUESTIONS)
  check('65 moves up a stage', nextStages(pastOf(classic, 65)).desire === 2)
  check('64 stays', nextStages(pastOf(classic, 64)).desire === 1)
  check('stage 3 stays at 3', nextStages(pastOf(take(drawTake('full', { desire: 3, action: 3, assent: 3 }, [], 3)), 90)).assent === 3)
  check('under 40 moves down', nextStages(pastOf(take(drawTake('full', { desire: 2, action: 2, assent: 2 }, [], 3)), 39)).action === 1)
  check('stage 1 stays at 1', nextStages(pastOf(classic, 10)).desire === 1)
  const mixed = nextStages({ items: classic, pct: { desire: 90, action: 50, assent: 20 } })
  check('each discipline moves on its own score', mixed.desire === 2 && mixed.action === 1 && mixed.assent === 1)

  // A retake rotates scenes: after the classic 27, a good score draws mostly new ones.
  const second = planTake('full', [pastOf(classic, 70)], 5)
  const repeats = take(second).filter(n => classic.includes(n)).length
  check('a retake at stage 2 shows new scenes first', repeats <= 27 - 18, repeats)
  check('a retake after a good score is harder', harderThan(take(second), classic).length === 3)
  const third = planTake('full', [pastOf(take(second), 70), pastOf(classic, 70)], 6)
  check('the third take reaches stage 3', DISCIPLINES.every(d => stageOf(take(third), d) === 3))
  check('least recently seen first: the third take reuses the classic before the second', take(third).filter(n => take(second).includes(n)).length <= take(third).filter(n => classic.includes(n)).length)

  // A member carrying a drawn free take over gets it topped up at the same stages.
  const free = drawTake('free', { desire: 2, action: 3, assent: 1 }, [], 8)
  const full = extendTake(free, 'full', stagesOf(take(free)), [take(free)], 8)
  check('extend keeps the free scenes', take(free).every(n => take(full).includes(n)))
  check('extend fills to 27', full.length === 27 && new Set(take(full)).size === 27)
  check('extend keeps each discipline at its stage', stageOf(take(full), 'desire') === 2 && stageOf(take(full), 'action') === 3 && stageOf(take(full), 'assent') === 1)

  // Old saved results (the classic 27) score the same from their responses alone.
  const r = all('full', q => (q.discipline === 'assent' ? 1 : 3))
  const fromItems = score('full', r, itemsOf(r).map(n => ALL_SCENES.find(q => q.n === n)!))
  check('scoring from response keys matches the classic score', JSON.stringify(fromItems) === JSON.stringify(score('full', r)))
}

console.log(`${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
