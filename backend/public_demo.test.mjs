import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const cwd = new URL('.', import.meta.url);
test('public demo seeds isolated fake data, uses allowed origin and disables AI', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kmuthon-public-demo-'));
  const port = 32000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, DEMO_PUBLIC:'1', DEMO_SCENARIO:'camera', DATA_DIR:join(dir, 'demo'), CORS_ORIGINS:'https://frontend.example', PORT:String(port), OPENAI_API_KEY:'test-only', OPENAI_MODEL:'test-only' };
  const child = spawn(process.execPath, ['server.mjs'], { cwd, env, stdio:['ignore','pipe','pipe'] });
  try {
    await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(([code]) => { throw new Error(`server exited ${code}`); })]);
    const base = `http://127.0.0.1:${port}`;
    let res = await fetch(`${base}/api/me`, { headers:{origin:'https://frontend.example'} });
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://frontend.example'); assert.equal((await res.json()).name, '최서구');
    res = await fetch(`${base}/api/semesters/sem_2026_2/archive`); assert.equal((await res.json()).reduce((n, c) => n + c.photoCount, 0), 41);
    res = await fetch(`${base}/api/courses/course_number_theory/weeks/3/summary`, { method:'POST' }); assert.equal(res.status, 503); assert.equal((await res.json()).error.code, 'SUMMARY_UNAVAILABLE');
    const metadata = JSON.parse(await readFile(join(dir, 'demo', 'demo-metadata.json'), 'utf8')); assert.equal(metadata.isSynthetic, true);
    const unsafe = join(dir, 'existing'); await mkdir(unsafe);
    const bad = spawnSync(process.execPath, ['server.mjs'], { cwd, env: {...env, DATA_DIR:unsafe}, encoding:'utf8' }); assert.notEqual(bad.status, 0); assert.match(bad.stderr, /synthetic data directory/);
    const noOrigin = spawnSync(process.execPath, ['server.mjs'], { cwd, env: {...env, CORS_ORIGINS:''}, encoding:'utf8' }); assert.notEqual(noOrigin.status, 0); assert.match(noOrigin.stderr, /CORS_ORIGINS/);
  } finally { child.kill(); if (child.exitCode === null) await once(child, 'exit'); await rm(dir, {recursive:true,force:true}); }
});

test('optional public demo mock is visibly labeled and completes capture and summary', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kmuthon-public-mock-'));
  const port = 32000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['server.mjs'], { cwd, env: { ...process.env, DEMO_PUBLIC:'1', DEMO_AI_MODE:'mock', DEMO_SCENARIO:'camera', DATA_DIR:join(dir, 'demo'), CORS_ORIGINS:'https://frontend.example', PORT:String(port), OPENAI_API_KEY:'must-not-be-used', OPENAI_MODEL:'must-not-be-used' }, stdio:['ignore','pipe','pipe'] });
  try {
    await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(([code]) => { throw new Error(`server exited ${code}`); })]);
    const base = `http://127.0.0.1:${port}`;
    const form = new FormData(); form.set('file', new Blob([Buffer.from('89504e470d0a1a0a00000000', 'hex')]), 'demo.png');
    for (const [k,v] of Object.entries({ semesterId:'sem_2026_2', source:'camera', classification:'manual', courseId:'course_number_theory', weekNumber:'3', capturedAt:'2026-12-20T10:00:00+09:00', clientRequestId:'demo-shot' })) form.set(k,v);
    let res = await fetch(`${base}/api/photos`, { method:'POST', body:form }); assert.equal(res.status, 201); const saved = await res.json();
    let photo;
    for (let i = 0; i < 50; i++) { photo = await (await fetch(`${base}/api/photos/${saved.id}`)).json(); if (photo.analysisStatus === 'completed') break; await new Promise(resolve => setTimeout(resolve, 10)); }
    assert.equal(photo.analysisStatus, 'completed'); assert.match(photo.rawText, /실제 사진을 인식한 결과가 아닙니다/);
    res = await fetch(`${base}/api/courses/course_number_theory/weeks/3/summary`, { method:'POST' }); assert.equal(res.status, 200); assert.match((await res.json()).text, /실제 AI가 생성한 요약이 아닙니다/);
    const schedule = new FormData(); schedule.set('file', new Blob([Buffer.from('89504e470d0a1a0a00000000', 'hex')]), 'schedule.png');
    res = await fetch(`${base}/api/semesters/sem_2026_2/timetable/analysis`, { method:'POST', body:schedule }); assert.equal(res.status, 200); const preview = await res.json(); assert.equal(preview.courses.length, 6); assert.match(preview.unreadableNotes[0], /이미지는 분석되지 않았습니다/);
  } finally { child.kill(); if (child.exitCode === null) await once(child, 'exit'); await rm(dir, {recursive:true,force:true}); }
});
