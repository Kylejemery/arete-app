// npm test  (node --test --experimental-strip-types)
import test from 'node:test';
import assert from 'node:assert';
import { Recorder, Segmenter, rms } from './audio.ts';

function frame(amplitude: number): Uint8Array {
  const out = new Uint8Array(3200);
  const v = new DataView(out.buffer);
  for (let i = 0; i < 1600; i++) v.setInt16(i * 2, i % 2 ? amplitude : -amplitude, true);
  return out;
}

test('rms of a square wave is its amplitude', () => {
  assert.strictEqual(Math.round(rms(frame(1000))), 1000);
  assert.strictEqual(rms(frame(0)), 0);
});

test('segmenter cuts one utterance after the hang time', () => {
  const s = new Segmenter({ hangFrames: 5 });
  for (let i = 0; i < 20; i++) assert.strictEqual(s.push(frame(20)), null);
  let u = null;
  for (let i = 0; i < 15; i++) u = s.push(frame(4000), 'other') ?? u;
  assert.strictEqual(u, null);
  for (let i = 0; i < 5; i++) u = s.push(frame(20)) ?? u;
  assert.ok(u);
  assert.strictEqual(u!.speaker, 'other');
  assert.ok(u!.seconds >= 1.5 && u!.seconds <= 2.3, String(u!.seconds));
});

test('segmenter drops a click as noise', () => {
  const s = new Segmenter({ hangFrames: 3, minVoicedFrames: 6 });
  let u = s.push(frame(5000));
  for (let i = 0; i < 4; i++) u = s.push(frame(10)) ?? u;
  assert.strictEqual(u, null);
});

test('segmenter caps a long monologue', () => {
  const s = new Segmenter({ maxFrames: 30 });
  let u = null;
  for (let i = 0; i < 30 && !u; i++) u = s.push(frame(4000), 'me');
  assert.ok(u);
  assert.strictEqual(u!.speaker, 'me');
});

test('recorder stops growing at its cap', () => {
  const r = new Recorder(1);
  for (let i = 0; i < 25; i++) r.push(frame(100));
  assert.ok(r.seconds <= 1);
  assert.strictEqual(r.take().length, 32000);
  assert.strictEqual(r.seconds, 0);
});
