import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAssistantJson, removePendingUserMessage, trimHistory } from './chat-utils.js';

test('trims conversation history in complete pairs and keeps user first', () => {
  const history = Array.from({ length: 10 }, (_, index) => [
    { role: 'user', content: `user ${index}` },
    { role: 'assistant', content: `assistant ${index}` },
  ]).flat();
  history.push({ role: 'user', content: 'latest' });

  trimHistory(history);

  assert.equal(history.length, 19);
  assert.equal(history[0].role, 'user');
  assert.equal(history.at(-1).content, 'latest');
});

test('removes only the pending user message after a failed request', () => {
  const existing = { role: 'user', content: 'old' };
  const pending = { role: 'user', content: 'new' };
  const history = [existing, { role: 'assistant', content: 'reply' }, pending];

  removePendingUserMessage(history, pending);

  assert.deepEqual(history, [existing, { role: 'assistant', content: 'reply' }]);
});

test('parses JSON in a fenced block or surrounding prose', () => {
  assert.deepEqual(parseAssistantJson('```json\n{"action":"search","place":"약국"}\n```'), {
    action: 'search',
    place: '약국',
  });
  assert.deepEqual(parseAssistantJson('응답: {"action":"chat","message":"괄호 } 포함"} 끝'), {
    action: 'chat',
    message: '괄호 } 포함',
  });
});

test('returns null for malformed model JSON', () => {
  assert.equal(parseAssistantJson('```json\n{broken}\n```'), null);
});
