const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://api.openai.com/v1/responses') {
    const input = JSON.parse(options.body).input[0].content;
    const text = input.some(x => x.type === 'input_image') ? '자동 추출 텍스트' : '주차 통합 요약';
    return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return realFetch(url, options);
};
