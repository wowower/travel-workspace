export async function runCloudAgent(instructions, prompt, apiKey) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.TRAVEL_OPENAI_MODEL || 'gpt-5-mini',
      instructions,
      input: prompt,
      tools: [{ type: 'web_search' }],
      max_tool_calls: 12,
      max_output_tokens: 10000,
      store: false
    }),
    signal: AbortSignal.timeout(600_000)
  });
  if (!response.ok) throw new Error('模型服务请求失败（HTTP ' + response.status + '）。请检查服务器的 API 配置和额度。');
  const data = await response.json();
  const answer = data.output?.filter(item => item.type === 'message')
    .flatMap(item => item.content.filter(part => part.type === 'output_text').map(part => part.text)).join('\n\n');
  if (data.status !== 'completed' || !answer) throw new Error('模型未返回完整行程，请重试。');
  return answer;
}
