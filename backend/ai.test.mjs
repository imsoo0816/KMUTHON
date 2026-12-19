import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAiClient } from './ai.mjs';

test('AI client sends image data and extracts the Responses API message', async () => {
  let received;
  const client = createAiClient({ apiKey: 'test-only', model: 'test-model', fetchImpl: async (url, options) => {
    received = { url, body: JSON.parse(options.body), headers: options.headers };
    return { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '판서 내용' }] }] }) };
  } });
  assert.equal(await client.analyze(Buffer.from('abc'), 'image/png'), '판서 내용');
  assert.equal(received.url, 'https://api.openai.com/v1/responses');
  assert.equal(received.body.store, false);
  assert.equal(received.body.input[0].content[1].image_url, 'data:image/png;base64,YWJj');
  assert.equal(await client.summarize('자료'), '판서 내용');
  assert.match(received.body.input[0].content[0].text, /자료/);
  await client.analyzeTimetable(Buffer.from('abc'), 'image/png');
  assert.equal(received.body.text.format.type, 'json_schema');
  assert.equal(received.body.text.format.strict, true);
});

test('AI client rejects missing configuration and incomplete output', async () => {
  assert.equal(createAiClient({ apiKey: '', model: 'example' }), null);
  const client = createAiClient({ apiKey: 'test', model: 'test', fetchImpl: async () => ({ ok: true, json: async () => ({ status: 'incomplete', output: [] }) }) });
  await assert.rejects(client.summarize('text'), /incomplete/);
});
