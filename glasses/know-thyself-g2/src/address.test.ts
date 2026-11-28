import test from 'node:test';
import assert from 'node:assert';
import { addressedTo } from './address.ts';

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
