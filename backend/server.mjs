import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, unlink, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyCurrentClass, weekForDate } from './classification.mjs';
import { createAiClient } from './ai.mjs';
import { demoAi } from './demo-ai.mjs';

const publicDemo = process.env.DEMO_PUBLIC === '1';
const demoScenario = process.env.DEMO_SCENARIO || 'camera';
const demoAiMode = process.env.DEMO_AI_MODE || 'disabled';
const allowedOrigins = new Set((process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean));
if (publicDemo) {
  if (!['archive', 'camera'].includes(demoScenario)) throw new Error('DEMO_SCENARIO must be archive or camera');
  if (!['disabled', 'mock'].includes(demoAiMode)) throw new Error('DEMO_AI_MODE must be disabled or mock');
  if (!process.env.DATA_DIR) throw new Error('DATA_DIR must point to a dedicated demo directory');
  if (!allowedOrigins.size || [...allowedOrigins].some(value => { try { const u = new URL(value); return u.protocol !== 'https:' || u.origin !== value; } catch { return true; } })) throw new Error('CORS_ORIGINS must list explicit HTTPS frontend origins');
}
const root = process.env.DATA_DIR || fileURLToPath(new URL('./data/', import.meta.url));
if (publicDemo) {
  let present = true;
  try { await access(root); } catch (e) { if (e.code === 'ENOENT') present = false; else throw e; }
  if (!present) {
    const script = fileURLToPath(new URL('./seed_demo.py', import.meta.url));
    const result = spawnSync('python3', [script, '--scenario', demoScenario, '--output', root], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`Failed to initialize demo data: ${result.stderr.trim()}`);
  }
  let marker;
  try { marker = JSON.parse(await readFile(join(root, 'demo-metadata.json'), 'utf8')); } catch { throw new Error('Public demo requires an initialized synthetic data directory'); }
  if (marker.isSynthetic !== true || marker.scenario !== demoScenario || marker.assetSet !== 'asset59') throw new Error('Demo data directory must be an asset59 synthetic dataset matching DEMO_SCENARIO');
  try { await access(join(root, 'archive.sqlite')); } catch { throw new Error('Demo database is missing'); }
}
await mkdir(join(root, 'photos'), { recursive: true });
const db = new DatabaseSync(join(root, 'archive.sqlite'));
db.exec(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
// Existing local demo databases were created before the optional profile name.
if (!db.prepare('PRAGMA table_info(settings)').all().some(column => column.name === 'displayName')) db.exec('ALTER TABLE settings ADD COLUMN displayName TEXT');
// A process restart interrupts in-flight work; users can explicitly retry it.
db.exec("UPDATE photos SET analysisStatus='failed' WHERE analysisStatus='processing'");
// Public demo never makes billable AI calls, even if credentials are present.
const ai = publicDemo ? (demoAiMode === 'mock' ? demoAi : null) : createAiClient({ apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL });
const analysisJobs = new Map();
const summaryJobs = new Map();
const q = (sql, ...args) => db.prepare(sql).all(...args);
const one = (sql, ...args) => db.prepare(sql).get(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const problem = (status, code, message) => Object.assign(new Error(message), { status, code });
const missing = () => problem(404, 'NOT_FOUND', '요청한 자료를 찾을 수 없습니다.');
function semester(id) { return one('SELECT * FROM semesters WHERE id=?', id) || (() => { throw missing(); })(); }
function course(id) { if (typeof id !== 'string' || !id) throw bad('과목을 선택해 주세요.'); return one('SELECT * FROM courses WHERE id=?', id) || (() => { throw missing(); })(); }
function photo(id) { return one('SELECT * FROM photos WHERE id=?', id) || (() => { throw missing(); })(); }
function bumpVersion(courseId, weekNumber) { run('INSERT INTO week_versions(courseId,weekNumber,contentVersion) VALUES(?,?,1) ON CONFLICT(courseId,weekNumber) DO UPDATE SET contentVersion=contentVersion+1', courseId, weekNumber); }
function version(courseId, weekNumber) { return one('SELECT contentVersion FROM week_versions WHERE courseId=? AND weekNumber=?', courseId, weekNumber)?.contentVersion || 0; }
function summaryFor(courseId, weekNumber) { const saved = one('SELECT * FROM weekly_summaries WHERE courseId=? AND weekNumber=?', courseId, weekNumber); return saved ? { status: saved.basedOnVersion === version(courseId, weekNumber) ? 'completed' : 'stale', text: saved.text, basedOnVersion: saved.basedOnVersion, generatedAt: saved.generatedAt } : { status: 'not_generated', text: null }; }
function schedulesFor(id) { return q('SELECT s.*, c.name AS courseName FROM schedules s JOIN courses c ON c.id=s.courseId WHERE c.semesterId=?', id).map(s => ({ ...s, course: { id: s.courseId, name: s.courseName } })); }
function validSchedule(s) { return Number.isInteger(s.weekday) && s.weekday >= 1 && s.weekday <= 7 && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.startTime) && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.endTime) && s.startTime < s.endTime; }
function validSemester(s) {
  if (typeof s.name !== 'string' || !s.name.trim() || typeof s.startDate !== 'string' || typeof s.endDate !== 'string' || typeof s.timezone !== 'string') return false;
  try { new Intl.DateTimeFormat('en', { timeZone: s.timezone }); weekForDate(s, s.startDate); return true; } catch { return false; }
}
function weekBounds(s, n) {
  if (!Number.isInteger(n) || n < 1) throw problem(400, 'INVALID_WEEK', '올바른 주차를 선택해 주세요.');
  const start = new Date(`${s.startDate}T00:00:00Z`); const monday = new Date(start); monday.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7 + (n - 1) * 7);
  const date = monday.toISOString().slice(0, 10) < s.startDate ? s.startDate : monday.toISOString().slice(0, 10);
  const result = weekForDate(s, date); if (!result || result.weekNumber !== n) throw problem(400, 'INVALID_WEEK', '학기 범위의 주차를 선택해 주세요.'); return result;
}
function photoView(p) { const analysis = one('SELECT rawText,imageDescription,unreadableNotes,updatedAt FROM photo_analysis WHERE photoId=?', p.id); return { ...p, rawText: analysis?.rawText ?? null, imageDescription: analysis?.imageDescription ?? null, unreadableNotes: analysis?.unreadableNotes ?? null, imageUrl: `/api/photos/${p.id}/image`, thumbnailUrl: `/api/photos/${p.id}/image` }; }
function localDateTime(at, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` };
}
function classPhotoCount(s, match, at) {
  const date = localDateTime(at, s.timezone).date;
  const { startTime, endTime } = match.schedule;
  return q("SELECT capturedAt FROM photos WHERE courseId=? AND weekNumber=? AND source='camera'", match.course.id, match.weekNumber).filter(p => {
    if (!p.capturedAt) return false;
    const local = localDateTime(p.capturedAt, s.timezone);
    return local.date === date && local.time >= `${startTime}:00` && local.time < `${endTime}:00`;
  }).length;
}
function uploadView(p) {
  const result = photoView(p);
  if (p.source !== 'camera') return result;
  if (p.classification === 'manual' && p.captureSessionId) {
    result.sessionPhotoCount = one("SELECT COUNT(*) AS count FROM photos WHERE source='camera' AND captureSessionId=? AND courseId=? AND weekNumber=?", p.captureSessionId, p.courseId, p.weekNumber).count;
  } else if (p.classification === 'automatic') {
    const s = semester(p.semesterId); const match = classifyCurrentClass(s, schedulesFor(s.id), p.capturedAt);
    if (match.status === 'matched' && match.course.id === p.courseId && match.weekNumber === p.weekNumber) result.sessionPhotoCount = classPhotoCount(s, match, p.capturedAt);
  }
  return result;
}
function startAnalysis(id) {
  if (!ai) return false;
  const p = photo(id);
  if (p.analysisStatus === 'processing') return false;
  const job = Symbol('analysis'); analysisJobs.set(id, job);
  run("UPDATE photos SET analysisStatus='processing' WHERE id=?", id);
  (async () => {
    try {
      const result = await ai.analyze(await readFile(join(root, 'photos', id)), p.mime);
      const current = one('SELECT * FROM photos WHERE id=?', id);
      // A manual edit or deletion during analysis must win over the older result.
      if (!current || current.analysisStatus !== 'processing' || analysisJobs.get(id) !== job) return;
      db.exec('BEGIN');
      try { run('INSERT INTO photo_analysis VALUES(?,?,?,?,?) ON CONFLICT(photoId) DO UPDATE SET rawText=excluded.rawText,imageDescription=NULL,unreadableNotes=NULL,updatedAt=excluded.updatedAt', id, result, null, null, new Date().toISOString()); run("UPDATE photos SET analysisStatus='completed' WHERE id=?", id); bumpVersion(current.courseId, current.weekNumber); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    } catch (e) { console.error('Photo analysis failed:', e.message); if (analysisJobs.get(id) === job) run("UPDATE photos SET analysisStatus='failed' WHERE id=? AND analysisStatus='processing'", id); } finally { if (analysisJobs.get(id) === job) analysisJobs.delete(id); }
  })();
  return true;
}
function respond(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
async function body(req, limit = 1024 * 1024) { const chunks = []; let size = 0; for await (const chunk of req) { size += chunk.length; if (size > limit) throw problem(413, 'UPLOAD_TOO_LARGE', '요청 크기가 너무 큽니다.'); chunks.push(chunk); } return Buffer.concat(chunks); }
async function json(req) { try { return JSON.parse((await body(req)).toString('utf8')); } catch (e) { if (e.status) throw e; throw problem(400, 'INVALID_REQUEST', 'JSON 요청을 확인해 주세요.'); } }
function imageMime(b) { if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'; if (b.length >= 8 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png'; if (b.length >= 12 && b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP') return 'image/webp'; return null; }
const bad = message => problem(400, 'INVALID_REQUEST', message);
function validateTimetable(courses) {
  if (!Array.isArray(courses) || courses.length < 1 || courses.length > 30) throw bad('수업은 1개 이상 30개 이하로 입력해 주세요.');
  const names = new Set();
  return courses.map(c => {
    if (!c || typeof c.name !== 'string' || !c.name.trim() || c.name.trim().length > 100) throw bad('과목명을 확인해 주세요.');
    const name = c.name.trim();
    if (names.has(name)) throw bad('같은 이름의 과목은 하나로 합쳐 주세요.');
    names.add(name);
    if (!Array.isArray(c.schedules) || !c.schedules.length || c.schedules.length > 14 || c.schedules.some(s => !s || !validSchedule(s))) throw problem(400, 'INVALID_SCHEDULE', '각 과목의 요일과 수업 시간을 확인해 주세요.');
    const slots = new Set();
    for (const s of c.schedules) { const key = `${s.weekday}:${s.startTime}:${s.endTime}`; if (slots.has(key)) throw problem(400, 'INVALID_SCHEDULE', '중복된 수업 시간을 확인해 주세요.'); slots.add(key); }
    return { name, schedules: c.schedules.map(({weekday,startTime,endTime}) => ({weekday,startTime,endTime})) };
  });
}
function recordedDates(photos, timezone) { return [...new Set(photos.filter(p => p.capturedAt).map(p => localDateTime(p.capturedAt, timezone).date))].sort(); }

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost'); const path = url.pathname; const method = req.method; let m;
  if (method === 'GET' && path === '/api/health') return respond(res, 200, { status: 'ok' });
  if (method === 'GET' && path === '/api/me') { const s = one('SELECT * FROM settings WHERE id=1'); return respond(res, 200, { id: 'demo', name: s.displayName, defaultExportMethod: s.defaultExportMethod, onboardingCompleted: Boolean(s.onboardingCompleted) }); }
  if (method === 'PATCH' && path === '/api/me/settings') { const b = await json(req); if (!['copy','txt','ai_prompt'].includes(b.defaultExportMethod)) throw bad('내보내기 방식을 확인해 주세요.'); run('UPDATE settings SET defaultExportMethod=? WHERE id=1', b.defaultExportMethod); return respond(res, 200, { defaultExportMethod: b.defaultExportMethod }); }
  if (method === 'POST' && path === '/api/onboarding/complete') { if (!one('SELECT id FROM semesters LIMIT 1') || !one('SELECT id FROM schedules LIMIT 1')) throw bad('학기와 시간표를 먼저 등록해 주세요.'); run('UPDATE settings SET onboardingCompleted=1 WHERE id=1'); return respond(res, 200, { onboardingCompleted: true }); }
  if (path === '/api/semesters' && method === 'GET') return respond(res, 200, q('SELECT * FROM semesters ORDER BY startDate DESC'));
  if (path === '/api/semesters' && method === 'POST') { const b = await json(req); b.timezone ||= 'Asia/Seoul'; if (!validSemester(b)) throw bad('학기 정보를 확인해 주세요.'); const id = randomUUID(); run('INSERT INTO semesters VALUES(?,?,?,?,?)', id, b.name.trim(), b.startDate, b.endDate, b.timezone); return respond(res, 201, semester(id)); }
  if ((m = path.match(/^\/api\/semesters\/([^/]+)$/)) && method === 'PATCH') { const old = semester(m[1]); const b = await json(req); const next = { ...old, ...b }; if (!validSemester(next)) throw bad('학기 정보를 확인해 주세요.'); if ((old.startDate !== next.startDate || old.endDate !== next.endDate || old.timezone !== next.timezone) && one('SELECT id FROM photos WHERE semesterId=? LIMIT 1', old.id)) throw problem(409, 'SEMESTER_HAS_PHOTOS', '사진이 있는 학기의 날짜와 시간대는 변경할 수 없습니다.'); run('UPDATE semesters SET name=?,startDate=?,endDate=?,timezone=? WHERE id=?', next.name.trim(), next.startDate, next.endDate, next.timezone, old.id); return respond(res, 200, semester(old.id)); }
  if ((m = path.match(/^\/api\/semesters\/([^/]+)\/timetable\/analysis$/)) && method === 'POST') {
    semester(m[1]); if (!ai) throw problem(503, 'ANALYSIS_UNAVAILABLE', '이미지 분석 서비스가 아직 설정되지 않았습니다.');
    const bytes = await body(req, 12 * 1024 * 1024); let form;
    try { form = await new Request('http://localhost', { method: 'POST', headers: { 'content-type': req.headers['content-type'] || '' }, body: bytes }).formData(); } catch { throw bad('multipart/form-data 요청을 확인해 주세요.'); }
    const file = form.get('file'); if (!file || typeof file.arrayBuffer !== 'function') throw bad('시간표 이미지가 필요합니다.');
    const image = Buffer.from(await file.arrayBuffer()); const mime = imageMime(image);
    if (!mime || image.length > 10 * 1024 * 1024) throw problem(400, 'UNSUPPORTED_IMAGE', '10MB 이하의 JPEG, PNG, WebP 이미지를 선택해 주세요.');
    let result; try { result = JSON.parse(await ai.analyzeTimetable(image, mime)); } catch(e) { console.error('Timetable analysis failed:', e.message); throw problem(502, 'ANALYSIS_FAILED', '시간표를 분석하지 못했습니다. 다시 시도해 주세요.'); }
    if (!result || !Array.isArray(result.courses) || !Array.isArray(result.unreadableNotes) || result.unreadableNotes.some(n => typeof n !== 'string')) throw problem(502, 'ANALYSIS_FAILED', '시간표 분석 결과를 확인하지 못했습니다.');
    try { if (result.courses.length) validateTimetable(result.courses); } catch { throw problem(502, 'ANALYSIS_FAILED', '시간표 분석 결과를 확인하지 못했습니다.'); }
    return respond(res, 200, { courses: result.courses, unreadableNotes: result.unreadableNotes });
  }
  if ((m = path.match(/^\/api\/semesters\/([^/]+)\/timetable\/confirm$/)) && method === 'POST') {
    const s = semester(m[1]); const b = await json(req); const courses = validateTimetable(b.courses);
    const existing = q('SELECT * FROM courses WHERE semesterId=?', s.id); const seen = new Set();
    for (const c of existing) { if (seen.has(c.name)) throw problem(409, 'DUPLICATE_COURSE_NAME', '같은 이름의 기존 과목을 정리한 뒤 다시 시도해 주세요.'); seen.add(c.name); }
    db.exec('BEGIN');
    try {
      run('DELETE FROM schedules WHERE courseId IN (SELECT id FROM courses WHERE semesterId=?)', s.id);
      for (const c of courses) {
        let match = existing.find(e => e.name === c.name); if (!match) { match = { id: randomUUID() }; run('INSERT INTO courses VALUES(?,?,?)', match.id, s.id, c.name); }
        for (const slot of c.schedules) run('INSERT INTO schedules VALUES(?,?,?,?,?)', randomUUID(), match.id, slot.weekday, slot.startTime, slot.endTime);
      }
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
    return respond(res, 200, { courses: q('SELECT * FROM courses WHERE semesterId=? ORDER BY name', s.id), scheduleCount: courses.reduce((n,c) => n + c.schedules.length, 0) });
  }
  if ((m = path.match(/^\/api\/semesters\/([^/]+)\/courses$/))) { semester(m[1]); if (method === 'GET') return respond(res, 200, q('SELECT * FROM courses WHERE semesterId=? ORDER BY name', m[1])); if (method === 'POST') { const b = await json(req); if (typeof b.name !== 'string' || !b.name.trim()) throw bad('과목명을 입력해 주세요.'); const id = randomUUID(); run('INSERT INTO courses VALUES(?,?,?)', id, m[1], b.name.trim()); return respond(res, 201, course(id)); } }
  if ((m = path.match(/^\/api\/courses\/([^/]+)$/)) && method === 'GET') { const c = course(m[1]); return respond(res, 200, { ...c, schedules: q('SELECT * FROM schedules WHERE courseId=? ORDER BY weekday,startTime', c.id) }); }
  if ((m = path.match(/^\/api\/courses\/([^/]+)$/)) && method === 'PATCH') { const c = course(m[1]); const b = await json(req); if (typeof b.name !== 'string' || !b.name.trim()) throw bad('과목명을 입력해 주세요.'); run('UPDATE courses SET name=? WHERE id=?', b.name.trim(), c.id); return respond(res, 200, course(c.id)); }
  if ((m = path.match(/^\/api\/courses\/([^/]+)$/)) && method === 'DELETE') { const c = course(m[1]); if (one('SELECT id FROM photos WHERE courseId=? LIMIT 1', c.id)) throw problem(409, 'COURSE_HAS_PHOTOS', '사진이 있는 과목은 삭제할 수 없습니다.'); db.exec('BEGIN'); try { run('DELETE FROM weekly_summaries WHERE courseId=?', c.id); run('DELETE FROM week_versions WHERE courseId=?', c.id); run('DELETE FROM courses WHERE id=?', c.id); db.exec('COMMIT'); } catch(e) { db.exec('ROLLBACK'); throw e; } res.writeHead(204); return res.end(); }
  if ((m = path.match(/^\/api\/courses\/([^/]+)\/schedules$/))) { course(m[1]); if (method === 'GET') return respond(res, 200, q('SELECT * FROM schedules WHERE courseId=?', m[1])); if (method === 'POST') { const b = await json(req); if (!validSchedule(b)) throw problem(400, 'INVALID_SCHEDULE', '요일과 수업 시간을 확인해 주세요.'); const id = randomUUID(); run('INSERT INTO schedules VALUES(?,?,?,?,?)', id, m[1], b.weekday, b.startTime, b.endTime); return respond(res, 201, one('SELECT * FROM schedules WHERE id=?', id)); } }
  if ((m = path.match(/^\/api\/schedules\/([^/]+)$/))) { const old = one('SELECT * FROM schedules WHERE id=?', m[1]); if (!old) throw missing(); if (method === 'PATCH') { const next = { ...old, ...await json(req) }; if (!validSchedule(next)) throw problem(400, 'INVALID_SCHEDULE', '요일과 수업 시간을 확인해 주세요.'); run('UPDATE schedules SET weekday=?,startTime=?,endTime=? WHERE id=?', next.weekday, next.startTime, next.endTime, old.id); return respond(res, 200, one('SELECT * FROM schedules WHERE id=?', old.id)); } if (method === 'DELETE') { run('DELETE FROM schedules WHERE id=?', old.id); res.writeHead(204); return res.end(); } }
  if ((m = path.match(/^\/api\/semesters\/([^/]+)\/current-class$/)) && method === 'GET') { const s = semester(m[1]); const at = url.searchParams.get('at') || new Date().toISOString(); let result; try { result = classifyCurrentClass(s, schedulesFor(s.id), at); } catch { throw bad('시간대가 포함된 올바른 촬영 시각을 입력해 주세요.'); } if (result.status === 'matched') result.sessionPhotoCount = classPhotoCount(s, result, at); return respond(res, 200, result); }
  if (path === '/api/photos' && method === 'POST') {
    const bytes = await body(req, 12 * 1024 * 1024); let form; try { form = await new Request('http://localhost', { method: 'POST', headers: { 'content-type': req.headers['content-type'] || '' }, body: bytes }).formData(); } catch { throw bad('multipart/form-data 요청을 확인해 주세요.'); }
    const get = name => { const v = form.get(name); return typeof v === 'string' ? v : null; }; const file = form.get('file'); const requestId = get('clientRequestId');
    if (!requestId || requestId.length > 200 || !file || typeof file.arrayBuffer !== 'function') throw bad('사진과 clientRequestId가 필요합니다.');
    const prior = one('SELECT * FROM photos WHERE clientRequestId=?', requestId); if (prior) return respond(res, 200, uploadView(prior));
    const s = semester(get('semesterId')); const source = get('source'); const classification = get('classification'); const capturedAt = get('capturedAt');
    if (!['camera','gallery'].includes(source) || !['automatic','manual'].includes(classification)) throw bad('촬영 출처와 분류 방식을 확인해 주세요.');
    if (source === 'camera' && !capturedAt) throw bad('카메라 사진에는 촬영 시각이 필요합니다.');
    if (capturedAt && (!/(Z|[+-]\d\d:\d\d)$/i.test(capturedAt) || Number.isNaN(Date.parse(capturedAt)))) throw bad('시간대가 포함된 촬영 시각을 입력해 주세요.');
    let courseId = get('courseId'); let weekNumber = Number(get('weekNumber'));
    if (source === 'camera' && classification === 'automatic') { const match = classifyCurrentClass(s, schedulesFor(s.id), capturedAt); if (match.status !== 'matched') throw problem(409, 'NEEDS_MANUAL_SELECTION', '저장할 과목과 주차를 선택해 주세요.'); if ((courseId && courseId !== match.course.id) || (weekNumber && weekNumber !== match.weekNumber)) throw problem(409, 'CLASSIFICATION_CONFLICT', '촬영 시각의 수업이 변경되었습니다.'); courseId = match.course.id; weekNumber = match.weekNumber; }
    const c = course(courseId); if (c.semesterId !== s.id) throw bad('학기와 과목이 일치하지 않습니다.'); weekBounds(s, weekNumber);
    const image = Buffer.from(await file.arrayBuffer()); const mime = imageMime(image); if (!mime || image.length > 10 * 1024 * 1024) throw problem(400, 'UNSUPPORTED_IMAGE', '10MB 이하의 JPEG, PNG, WebP 이미지를 선택해 주세요.');
    const id = randomUUID(); await writeFile(join(root, 'photos', id), image, { flag: 'wx' });
    try { db.exec('BEGIN'); run('INSERT INTO photos(id,semesterId,courseId,weekNumber,capturedAt,uploadedAt,source,classification,clientRequestId,captureSessionId,mime) VALUES(?,?,?,?,?,?,?,?,?,?,?)', id, s.id, c.id, weekNumber, capturedAt, new Date().toISOString(), source, classification, requestId, get('captureSessionId'), mime); bumpVersion(c.id, weekNumber); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); await unlink(join(root, 'photos', id)); const existing = one('SELECT * FROM photos WHERE clientRequestId=?', requestId); if (existing) return respond(res, 200, uploadView(existing)); throw e; }
    startAnalysis(id); return respond(res, 201, uploadView(photo(id)));
  }
  if ((m = path.match(/^\/api\/photos\/([^/]+)\/image$/)) && method === 'GET') { const p = photo(m[1]); const image = await readFile(join(root, 'photos', p.id)); res.writeHead(200, { 'Content-Type': p.mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); return res.end(image); }
  if ((m = path.match(/^\/api\/photos\/([^/]+)\/analysis$/)) && method === 'PATCH') { const p = photo(m[1]); const b = await json(req); if (typeof b.rawText !== 'string' || b.rawText.length > 200000 || (b.imageDescription != null && typeof b.imageDescription !== 'string') || (b.unreadableNotes != null && typeof b.unreadableNotes !== 'string')) throw bad('분석 텍스트를 확인해 주세요.'); db.exec('BEGIN'); try { run('INSERT INTO photo_analysis VALUES(?,?,?,?,?) ON CONFLICT(photoId) DO UPDATE SET rawText=excluded.rawText,imageDescription=excluded.imageDescription,unreadableNotes=excluded.unreadableNotes,updatedAt=excluded.updatedAt', p.id, b.rawText, b.imageDescription ?? null, b.unreadableNotes ?? null, new Date().toISOString()); run("UPDATE photos SET analysisStatus='completed' WHERE id=?", p.id); bumpVersion(p.courseId, p.weekNumber); db.exec('COMMIT'); } catch(e) { db.exec('ROLLBACK'); throw e; } analysisJobs.delete(p.id); return respond(res, 200, photoView(photo(p.id))); }
  if ((m = path.match(/^\/api\/photos\/([^/]+)\/analysis\/retry$/)) && method === 'POST') { const p = photo(m[1]); if (!ai) throw problem(503, 'ANALYSIS_UNAVAILABLE', 'OCR 서비스가 아직 설정되지 않았습니다.'); if (p.analysisStatus === 'processing') throw problem(409, 'ANALYSIS_IN_PROGRESS', '이미 분석 중입니다.'); startAnalysis(p.id); return respond(res, 202, { id: p.id, analysisStatus: 'processing' }); }
  if ((m = path.match(/^\/api\/photos\/([^/]+)$/)) && method === 'PATCH') { const p = photo(m[1]); const b = await json(req); const c = course(b.courseId); if (c.semesterId !== p.semesterId) throw bad('같은 학기의 과목을 선택해 주세요.'); if (!Number.isInteger(b.weekNumber)) throw problem(400, 'INVALID_WEEK', '주차를 선택해 주세요.'); weekBounds(semester(c.semesterId), b.weekNumber); if (p.courseId !== c.id || p.weekNumber !== b.weekNumber) { db.exec('BEGIN'); try { run("UPDATE photos SET courseId=?,weekNumber=?,classification='manual' WHERE id=?", c.id, b.weekNumber, p.id); bumpVersion(p.courseId, p.weekNumber); bumpVersion(c.id, b.weekNumber); db.exec('COMMIT'); } catch(e) { db.exec('ROLLBACK'); throw e; } } return respond(res, 200, photoView(photo(p.id))); }
  if ((m = path.match(/^\/api\/photos\/([^/]+)$/)) && method === 'DELETE') { const p = photo(m[1]); db.exec('BEGIN'); try { run('DELETE FROM photos WHERE id=?', p.id); bumpVersion(p.courseId, p.weekNumber); db.exec('COMMIT'); } catch(e) { db.exec('ROLLBACK'); throw e; } analysisJobs.delete(p.id); try { await unlink(join(root, 'photos', p.id)); } catch(e) { console.error('Photo file cleanup failed:', e.message); } res.writeHead(204); return res.end(); }
  if ((m = path.match(/^\/api\/photos\/([^/]+)$/)) && method === 'GET') return respond(res, 200, photoView(photo(m[1])));
  if ((m = path.match(/^\/api\/semesters\/([^/]+)\/archive$/)) && method === 'GET') { semester(m[1]); return respond(res, 200, q('SELECT c.id, c.name, COUNT(p.id) AS photoCount, COUNT(DISTINCT p.weekNumber) AS recordedWeekCount FROM courses c LEFT JOIN photos p ON p.courseId=c.id WHERE c.semesterId=? GROUP BY c.id ORDER BY c.name', m[1])); }
  if ((m = path.match(/^\/api\/semesters\/([^/]+)\/photos$/)) && method === 'GET') { semester(m[1]); const courseId = url.searchParams.get('courseId'); const rows = courseId ? q('SELECT * FROM photos WHERE semesterId=? AND courseId=? ORDER BY capturedAt DESC, uploadedAt DESC', m[1], courseId) : q('SELECT * FROM photos WHERE semesterId=? ORDER BY capturedAt DESC, uploadedAt DESC', m[1]); return respond(res, 200, rows.map(photoView)); }
  if ((m = path.match(/^\/api\/courses\/([^/]+)\/weeks\/(\d+)\/summary$/)) && method === 'POST') {
    const c = course(m[1]); const w = Number(m[2]); weekBounds(semester(c.semesterId), w);
    if (!ai) throw problem(503, 'SUMMARY_UNAVAILABLE', 'AI 요약 서비스가 아직 설정되지 않았습니다.');
    const photos = q('SELECT * FROM photos WHERE courseId=? AND weekNumber=? ORDER BY capturedAt IS NULL,capturedAt,uploadedAt,id', c.id, w);
    if (!photos.length || photos.some(p => p.analysisStatus !== 'completed')) throw problem(409, 'SUMMARY_NOT_READY', '모든 사진의 분석을 완료한 후 요약할 수 있습니다.');
    const before = version(c.id, w); const key = `${c.id}:${w}`;
    const active = summaryJobs.get(key);
    if (active && active.version !== before) throw problem(409, 'SUMMARY_IN_PROGRESS', '이전 자료의 요약이 끝나면 다시 시도해 주세요.');
    if (active) return respond(res, 200, await active.promise);
    const text = photos.map((p, i) => { const a = photoView(p); return [`[사진 ${i + 1} | ${p.capturedAt || '촬영 일시 미확인'}]`, a.rawText || '', a.imageDescription ? `[이미지 설명] ${a.imageDescription}` : '', a.unreadableNotes ? `[판독 어려움] ${a.unreadableNotes}` : ''].filter(Boolean).join('\n'); }).join('\n\n');
    const promise = (async () => {
      let result; try { result = await ai.summarize(text); } catch(e) { console.error('Summary failed:', e.message); throw problem(502, 'SUMMARY_FAILED', '요약 생성에 실패했습니다.'); }
      if (version(c.id, w) !== before) throw problem(409, 'SUMMARY_STALE', '자료가 변경되어 요약을 다시 생성해야 합니다.');
      run('INSERT INTO weekly_summaries VALUES(?,?,?,?,?) ON CONFLICT(courseId,weekNumber) DO UPDATE SET text=excluded.text,basedOnVersion=excluded.basedOnVersion,generatedAt=excluded.generatedAt', c.id, w, result, before, new Date().toISOString());
      return summaryFor(c.id, w);
    })();
    summaryJobs.set(key, { version: before, promise });
    try { return respond(res, 200, await promise); } finally { summaryJobs.delete(key); }
  }
  if ((m = path.match(/^\/api\/courses\/([^/]+)\/weeks(?:\/(\d+))?$/)) && method === 'GET') { const c = course(m[1]); const s = semester(c.semesterId); const rows = q('SELECT * FROM photos WHERE courseId=? ORDER BY capturedAt IS NULL, capturedAt, uploadedAt, id', c.id); if (m[2]) { const w = weekBounds(s, Number(m[2])); const photos = rows.filter(p => p.weekNumber === w.weekNumber).map(photoView); const analysisCounts = { completed: 0, pending: 0, processing: 0, failed: 0 }; for (const p of photos) analysisCounts[p.analysisStatus]++; return respond(res, 200, { courseId: c.id, courseName: c.name, ...w, recordedDates: recordedDates(photos, s.timezone), photoCount: photos.length, contentVersion: version(c.id, w.weekNumber), analysisCounts, photos, summary: summaryFor(c.id, w.weekNumber) }); } const last = weekForDate(s, s.endDate).weekNumber; return respond(res, 200, Array.from({ length: last }, (_, i) => { const w = weekBounds(s, i + 1); const photos = rows.filter(p => p.weekNumber === i + 1); return { ...w, recordedDates: recordedDates(photos, s.timezone), photoCount: photos.length, summaryStatus: summaryFor(c.id, i + 1).status }; })); }
  throw missing();
}
const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); }
  if (req.method === 'OPTIONS') { res.writeHead(origin && allowedOrigins.has(origin) ? 204 : 403); return res.end(); }
  return handle(req, res).catch(e => { if (!e.status) console.error(e); if (!res.headersSent) respond(res, e.status || 500, { error: { code: e.code || 'INTERNAL_ERROR', message: e.status ? e.message : '서버 오류가 발생했습니다.' } }); else res.destroy(); });
});
const port = Number(process.env.PORT || 3000); const host = publicDemo ? '0.0.0.0' : '127.0.0.1';
server.listen(port, host, () => console.log(`Demo API listening on ${host}:${port}`));
