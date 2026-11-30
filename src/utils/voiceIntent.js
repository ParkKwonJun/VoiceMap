function normalizeAnswer(value) {
  return String(value || '').trim().replace(/[\s,.!?。！？]/g, '');
}

function isNo(value) {
  const answer = normalizeAnswer(value);
  return new Set(['아니', '아니요', '아뇨', '아니야', '아니에요', '싫어', '싫어요', '못찾겠어', '못찾겠어요', '취소', '그만']).has(answer);
}

function isYes(value) {
  const answer = normalizeAnswer(value);
  return new Set(['네', '예', '응', '맞아', '맞아요', '그래', '좋아', '확인', '출발', '어']).has(answer);
}

function interpretYesNo(value) {
  if (isNo(value)) return 'no';
  if (isYes(value)) return 'yes';
  return null;
}

export { isNo, isYes, interpretYesNo };
