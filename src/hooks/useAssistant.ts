export async function askAssistant(body: unknown) {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('AI 요청에 실패했습니다.');
  return response.json();
}
