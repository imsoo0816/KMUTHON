const realFetch = globalThis.fetch;
let summaryCalls = 0;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://api.openai.com/v1/responses') {
    const input = JSON.parse(options.body).input[0].content;
    const isImage = input.some(x => x.type === 'input_image');
    if (!isImage) await new Promise(resolve => setTimeout(resolve, 80));
    const text = isImage ? '자동 추출 텍스트' : `주차 통합 요약 ${++summaryCalls}`;
    return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return realFetch(url, options);
};
