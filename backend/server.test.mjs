import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('semester, classification, upload retry and archive work together', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kmuthon-test-'));
  const port = 32000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['server.mjs'], { cwd: new URL('.', import.meta.url), env: { ...process.env, OPENAI_API_KEY: '', OPENAI_MODEL: '', DATA_DIR: dir, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const [output] = await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(([code]) => { throw new Error(`server exited ${code}`); }), new Promise((_, reject) => setTimeout(() => reject(new Error('server start timeout')), 5000))]);
    assert.match(String(output), /listening/);
    const base = `http://127.0.0.1:${port}`;
    async function request(path, method = 'GET', data) { const res = await fetch(base + path, { method, ...(data ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}) }); return { status: res.status, data: await res.json() }; }
    const sem = await request('/api/semesters', 'POST', { name: '2026 2학기', startDate: '2026-09-01', endDate: '2026-12-18' }); assert.equal(sem.status, 201);
    const c = await request(`/api/semesters/${sem.data.id}/courses`, 'POST', { name: '디자인 연구' }); assert.equal(c.status, 201);
    const schedule = await request(`/api/courses/${c.data.id}/schedules`, 'POST', { weekday: 1, startTime: '10:00', endTime: '12:00' }); assert.equal(schedule.status, 201);
    assert.equal((await request(`/api/schedules/${schedule.data.id}`, 'PATCH', { endTime: '13:00' })).data.endTime, '13:00');
    const at = '2026-09-14T10:12:00+09:00'; const current = await request(`/api/semesters/${sem.data.id}/current-class?at=${encodeURIComponent(at)}`); assert.equal(current.data.weekNumber, 3);
    function form(id, courseId = c.data.id) { const f = new FormData(); f.set('file', new Blob([Buffer.from('89504e470d0a1a0a00000000', 'hex')], { type: 'image/png' }), 'photo.png'); for (const [k,v] of Object.entries({ semesterId:sem.data.id, source:'camera', classification:'automatic', capturedAt:at, clientRequestId:id, courseId, weekNumber:'3' })) f.set(k,v); return f; }
    let response = await fetch(`${base}/api/photos`, { method:'POST', body:form('one') }); assert.equal(response.status, 201); const p = await response.json(); assert.equal(p.weekNumber, 3);
    assert.equal((await request(`/api/semesters/${sem.data.id}`, 'PATCH', { startDate: '2026-09-02' })).status, 409);
    assert.equal((await fetch(`${base}/api/courses/${c.data.id}`, { method:'DELETE' })).status, 409);
    response = await fetch(`${base}/api/photos`, { method:'POST', body:form('one') }); assert.equal(response.status, 200); assert.equal((await response.json()).id, p.id);
    response = await fetch(`${base}/api/photos`, { method:'POST', body:form('two','wrong-course') }); assert.equal(response.status, 409);
    const archive = await request(`/api/semesters/${sem.data.id}/archive`); assert.equal(archive.data[0].photoCount, 1);
    const detail = await request(`/api/courses/${c.data.id}/weeks/3`); assert.equal(detail.data.photos[0].id, p.id); assert.equal(detail.data.photos[0].analysisStatus, 'pending');
    response = await fetch(`${base}${p.imageUrl}`); assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'image/png');
    let edit = await request(`/api/photos/${p.id}/analysis`, 'PATCH', { rawText: '판서 내용' }); assert.equal(edit.status, 200); assert.equal(edit.data.rawText, '판서 내용');
    let updated = await request(`/api/courses/${c.data.id}/weeks/3`); assert.equal(updated.data.contentVersion, 2); assert.equal(updated.data.analysisCounts.completed, 1);
    assert.equal((await request(`/api/courses/${c.data.id}/weeks/3/summary`, 'POST')).status, 503);
    edit = await request(`/api/photos/${p.id}`, 'PATCH', { courseId: c.data.id, weekNumber: 2 }); assert.equal(edit.data.weekNumber, 2);
    updated = await request(`/api/courses/${c.data.id}/weeks/3`); assert.equal(updated.data.contentVersion, 3); assert.equal(updated.data.photoCount, 0);
    updated = await request(`/api/courses/${c.data.id}/weeks/2`); assert.equal(updated.data.contentVersion, 1); assert.equal(updated.data.photos[0].rawText, '판서 내용');
    response = await fetch(`${base}/api/photos/${p.id}`, { method: 'DELETE' }); assert.equal(response.status, 204);
    assert.equal((await request(`/api/photos/${p.id}`)).status, 404);
    assert.equal((await request(`/api/courses/${c.data.id}/schedules`, 'POST', { weekday: 1, startTime: '15:00', endTime: '16:00' })).status, 201);
    async function shoot(id, capturedAt, classification = 'automatic', captureSessionId = '') {
      const f = new FormData(); f.set('file', new Blob([Buffer.from('89504e470d0a1a0a00000000', 'hex')]), 'photo.png');
      for (const [k,v] of Object.entries({ semesterId:sem.data.id, source:'camera', classification, capturedAt, clientRequestId:id, courseId:c.data.id, weekNumber:'3', captureSessionId })) f.set(k,v);
      const res = await fetch(`${base}/api/photos`, { method:'POST', body:f }); assert.equal(res.status, 201); return res.json();
    }
    assert.equal((await shoot('morning', at)).sessionPhotoCount, 1);
    assert.equal((await shoot('afternoon', '2026-09-14T15:10:00+09:00')).sessionPhotoCount, 1);
    assert.equal((await shoot('manual-1', '2026-09-14T20:00:00+09:00', 'manual', 'session-1')).sessionPhotoCount, 1);
    assert.equal((await shoot('manual-2', '2026-09-14T20:01:00+09:00', 'manual', 'session-1')).sessionPhotoCount, 2);
    const morning = await request(`/api/semesters/${sem.data.id}/current-class?at=${encodeURIComponent(at)}`);
    const afternoon = await request(`/api/semesters/${sem.data.id}/current-class?at=${encodeURIComponent('2026-09-14T15:30:00+09:00')}`);
    assert.equal(morning.data.sessionPhotoCount, 1); assert.equal(afternoon.data.sessionPhotoCount, 1);
    const simultaneous = await Promise.all([fetch(`${base}/api/photos`, { method:'POST', body:form('parallel') }), fetch(`${base}/api/photos`, { method:'POST', body:form('parallel') })]);
    assert.deepEqual(simultaneous.map(r => r.status).sort(), [200, 201]);
    const duplicateResults = await Promise.all(simultaneous.map(r => r.json())); assert.equal(duplicateResults[0].id, duplicateResults[1].id);
  } finally { child.kill(); if (child.exitCode === null) await once(child, 'exit'); await rm(dir, { recursive:true, force:true }); }
});

test('configured analysis and weekly summary persist and become stale after an edit', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kmuthon-ai-test-'));
  const port = 32000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['--import', './test-support/mock-ai.mjs', 'server.mjs'], { cwd: new URL('.', import.meta.url), env: { ...process.env, OPENAI_API_KEY: 'test-only', OPENAI_MODEL: 'test-only', DATA_DIR: dir, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw new Error('server exited'); })]);
    const base = `http://127.0.0.1:${port}`;
    async function post(path, body) { const res = await fetch(base + path, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body) }); assert.equal(res.status, 201); return res.json(); }
    const sem = await post('/api/semesters', { name:'학기', startDate:'2026-09-01', endDate:'2026-12-18' });
    const c = await post(`/api/semesters/${sem.id}/courses`, { name:'과목' });
    const form = new FormData(); form.set('file', new Blob([Buffer.from('89504e470d0a1a0a00000000', 'hex')]), 'photo.png');
    for (const [k,v] of Object.entries({ semesterId:sem.id, source:'gallery', classification:'manual', courseId:c.id, weekNumber:'3', clientRequestId:'test' })) form.set(k,v);
    let res = await fetch(`${base}/api/photos`, { method:'POST', body:form }); assert.equal(res.status, 201); const p = await res.json();
    let photo;
    for (let i = 0; i < 50; i++) { res = await fetch(`${base}/api/photos/${p.id}`); photo = await res.json(); if (photo.analysisStatus === 'completed') break; await new Promise(resolve => setTimeout(resolve, 10)); }
    assert.equal(photo.analysisStatus, 'completed'); assert.equal(photo.rawText, '자동 추출 텍스트');
    const summaries = await Promise.all([fetch(`${base}/api/courses/${c.id}/weeks/3/summary`, { method:'POST' }), fetch(`${base}/api/courses/${c.id}/weeks/3/summary`, { method:'POST' })]);
    assert.deepEqual(summaries.map(r => r.status), [200, 200]);
    assert.deepEqual(await Promise.all(summaries.map(r => r.json())).then(items => items.map(x => x.text)), ['주차 통합 요약 1', '주차 통합 요약 1']);
    res = await fetch(`${base}/api/photos/${p.id}/analysis`, { method:'PATCH', headers:{'content-type':'application/json'}, body:JSON.stringify({rawText:'수정된 텍스트'}) }); assert.equal(res.status, 200);
    res = await fetch(`${base}/api/courses/${c.id}/weeks/3`); assert.equal((await res.json()).summary.status, 'stale');
    const generating = fetch(`${base}/api/courses/${c.id}/weeks/3/summary`, { method:'POST' });
    await new Promise(resolve => setTimeout(resolve, 20));
    res = await fetch(`${base}/api/photos/${p.id}/analysis`, { method:'PATCH', headers:{'content-type':'application/json'}, body:JSON.stringify({rawText:'요약 중 변경'}) }); assert.equal(res.status, 200);
    res = await generating; assert.equal(res.status, 409); assert.equal((await res.json()).error.code, 'SUMMARY_STALE');
    res = await fetch(`${base}/api/courses/${c.id}/weeks/3`); const stale = await res.json(); assert.equal(stale.summary.status, 'stale'); assert.equal(stale.summary.text, '주차 통합 요약 1');
    await post(`/api/courses/${c.id}/schedules`, { weekday: 3, startTime:'09:00', endTime:'10:00' });
    const timetable = new FormData(); timetable.set('file', new Blob([Buffer.from('89504e470d0a1a0a00000000', 'hex')]), 'schedule.png');
    res = await fetch(`${base}/api/semesters/${sem.id}/timetable/analysis`, { method:'POST', body:timetable }); assert.equal(res.status, 200); const preview = await res.json(); assert.equal(preview.courses.length, 2);
    let schedules = await (await fetch(`${base}/api/courses/${c.id}/schedules`)).json(); assert.equal(schedules[0].weekday, 3);
    res = await fetch(`${base}/api/semesters/${sem.id}/timetable/confirm`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ courses:[{name:'과목',schedules:[{weekday:1,startTime:'12:00',endTime:'10:00'}]}] }) }); assert.equal(res.status, 400);
    schedules = await (await fetch(`${base}/api/courses/${c.id}/schedules`)).json(); assert.equal(schedules[0].weekday, 3);
    res = await fetch(`${base}/api/semesters/${sem.id}/timetable/confirm`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(preview) }); assert.equal(res.status, 200);
    schedules = await (await fetch(`${base}/api/courses/${c.id}/schedules`)).json(); assert.equal(schedules[0].weekday, 1);
    res = await fetch(`${base}/api/photos/${p.id}`); assert.equal(res.status, 200); assert.equal((await res.json()).courseId, c.id);
  } finally { child.kill(); if (child.exitCode === null) await once(child, 'exit'); await rm(dir, {recursive:true,force:true}); }
});
