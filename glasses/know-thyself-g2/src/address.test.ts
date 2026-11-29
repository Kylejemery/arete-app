import test from 'node:test';
import assert from 'node:assert';
import { addressedTo, isQuestion } from './address.ts';

test('punctuated and unpunctuated questions are questions', () => {
  assert.ok(isQuestion('Should I be afraid of dying?'));
  assert.ok(isQuestion('how do I stop worrying about what people think'));
  assert.ok(isQuestion('So what does he say about anger'));
  assert.ok(isQuestion('I read the Meditations last week. Why does he keep returning to death'));
  assert.ok(isQuestion('Tell me about the inner citadel'));
});

test('statements and fragments are not', () => {
  assert.ok(!isQuestion('I think the meeting went fine today.'));
  assert.ok(!isQuestion('What a day.'));
  assert.ok(!isQuestion('What a strange thing to say about him'));
  assert.ok(!isQuestion('Why not'));
  assert.ok(!isQuestion('Is it raining. No, it stopped and the sun is out.'));
  assert.ok(!isQuestion('Okay.'));
});

test('a name at the start is an address', () => {
  assert.deepStrictEqual(addressedTo('Epictetus, what is actually in my control?'), {
    counselor: 'epictetus',
    rest: 'what is actually in my control?',
  });
  assert.strictEqual(addressedTo('Marcus Aurelius: should I fear death?')?.counselor, 'marcus-aurelius');
  assert.strictEqual(addressedTo('Aurelius, why do people annoy me?')?.rest, 'why do people annoy me?');
});

test('loose transcriptions and greetings still count', () => {
  assert.strictEqual(addressedTo('Epic Tetus what should I do')?.counselor, 'epictetus');
  assert.strictEqual(addressedTo('epictitus, help')?.counselor, 'epictetus');
  assert.strictEqual(addressedTo('Hey Marcus, is anger ever useful?')?.counselor, 'marcus-aurelius');
  assert.strictEqual(addressedTo('Okay, Epictetus. Is wealth good?')?.rest, 'Is wealth good?');
});

test('the name alone leaves the question for the next utterance', () => {
  assert.deepStrictEqual(addressedTo('Epictetus.'), { counselor: 'epictetus', rest: '' });
});

test('talking about him is not talking to him', () => {
  assert.strictEqual(addressedTo('I was reading Epictetus last night'), null);
  assert.strictEqual(addressedTo('What would Marcus say about this?'), null);
  assert.strictEqual(addressedTo('Epictetian ethics are strict'), null);
});

import { memoryQuestion } from './address.ts';

test('questions about my own past go to memory', () => {
  assert.strictEqual(memoryQuestion('What did I decide about the Denver offer?'), 'What did I decide about the Denver offer?');
  assert.ok(memoryQuestion('When did I say I would call my sister'));
  assert.ok(memoryQuestion('Remind me what I promised Sam'));
  assert.ok(memoryQuestion('What have I been saying about work lately?'));
  assert.ok(memoryQuestion('Did I already tell you about the move?'));
  assert.strictEqual(memoryQuestion('Memory, what was the name of that book?'), 'what was the name of that book?');
  assert.strictEqual(memoryQuestion('Hey memory: what did Priya say?'), 'what did Priya say?');
});

test('questions for the counselors are not memory questions', () => {
  assert.strictEqual(memoryQuestion('What does Epictetus say about control?'), null);
  assert.strictEqual(memoryQuestion('Should I be afraid of dying?'), null);
  assert.strictEqual(memoryQuestion('I decided to go for a walk.'), null);
  assert.strictEqual(memoryQuestion('Memory.'), null);
  assert.strictEqual(memoryQuestion('How do I remember things better?'), null);
});
