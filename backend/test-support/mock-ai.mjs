const realFetch = globalThis.fetch;
let summaryCalls = 0;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://api.openai.com/v1/responses') {
    const input = JSON.parse(options.body).input[0].content;
    const isImage = input.some(x => x.type === 'input_image');
    if (!isImage) await new Promise(resolve => setTimeout(resolve, 80));
    const isTimetable = input.some(x => x.type === 'input_text' && x.text.includes('시간표 이미지'));
    const text = isTimetable ? JSON.stringify({ courses: [{ name: '과목', schedules: [{ weekday: 1, startTime: '10:00', endTime: '11:30' }] }, { name: '추가 과목', schedules: [{ weekday: 2, startTime: '13:00', endTime: '14:00' }] }], unreadableNotes: [] }) : isImage ? '자동 추출 텍스트' : `주차 통합 요약 ${++summaryCalls}`;
    return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return realFetch(url, options);
};
