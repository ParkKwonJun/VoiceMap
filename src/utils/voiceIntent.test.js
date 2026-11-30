import assert from 'node:assert/strict';
import test from 'node:test';
import { correctEmailSpeech, correctSpeech } from '../services/map.js';
import { interpretYesNo, isNo, isYes } from './voiceIntent.js';

test('only short explicit answers are treated as yes', () => {
  for (const answer of ['네', '예', '응', '맞아', '맞아요', '그래', '좋아', '확인', '출발', '어']) {
    assert.equal(isYes(answer), true, answer);
  }
  for (const answer of ['싫어', '못 찾겠어', '그렇게 하지 말아줘']) {
    assert.equal(isYes(answer), false, answer);
  }
});

test('no is interpreted before yes and ambiguous sentences stay unresolved', () => {
  assert.equal(isNo('싫어'), true);
  assert.equal(isNo('못 찾겠어'), true);
  assert.equal(interpretYesNo('싫어'), 'no');
  assert.equal(interpretYesNo('네, 출발'), null);
});

test('email-only speech correction preserves name spelling', () => {
  assert.equal(correctSpeech('김점순'), '김점순');
  assert.equal(correctEmailSpeech('kim 점 example 닷컴'), 'kim.example.com');
  assert.equal(correctEmailSpeech('user 앳 example 닷씨오닷케이알'), 'user@example.co.kr');
});
