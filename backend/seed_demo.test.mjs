import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const cwd = new URL('.', import.meta.url);
async function start(dataDir) {
  const port = 32000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['server.mjs'], { cwd, env: { ...process.env, DATA_DIR: dataDir, PORT: String(port), OPENAI_API_KEY: '', OPENAI_MODEL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(([code]) => { throw new Error(`server exited ${code}`); })]);
  return { child, base: `http://127.0.0.1:${port}` };
}

test('synthetic archive and camera seed create isolated usable databases', async () => {
  const root = await mkdtemp(join(tmpdir(), 'kmuthon-seed-'));
  const servers = [];
  try {
    for (const scenario of ['archive', 'camera']) {
      const output = join(root, scenario);
      const result = spawnSync('python3', ['seed_demo.py', '--scenario', scenario, '--output', output], { cwd, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      const metadata = JSON.parse(result.stdout); assert.equal(metadata.isSynthetic, true); assert.equal(metadata.assetSet, 'asset59');
      const duplicate = spawnSync('python3', ['seed_demo.py', '--scenario', scenario, '--output', output], { cwd, encoding: 'utf8' });
      assert.notEqual(duplicate.status, 0);
      assert.equal(JSON.parse(await readFile(join(output, 'demo-metadata.json'), 'utf8')).scenario, scenario);
      const { child, base } = await start(output); servers.push(child);
      const archive = await (await fetch(`${base}/api/semesters/sem_2026_2/archive`)).json();
      assert.equal(archive.length, 6);
      const me = await (await fetch(`${base}/api/me`)).json(); assert.equal(me.name, '최서구');
      const details = await (await fetch(`${base}/api/courses/course_number_theory/weeks/3`)).json();
      if (scenario === 'archive') {
        assert.equal(metadata.photoCount, 43); assert.equal(details.photoCount, 5); assert.equal(details.summary.status, 'completed');
        assert.deepEqual(details.recordedDates, ['2026-12-16', '2026-12-20']);
        assert.equal(archive.reduce((sum, item) => sum + item.photoCount, 0), 43);
        const image = await fetch(base + details.photos[0].imageUrl); assert.equal(image.status, 200); assert.equal(image.headers.get('content-type'), 'image/png');
        const expected = await readFile(new URL(`./fixtures/asset59/assets/${details.photos[0].id}.png`, import.meta.url));
        assert.deepEqual(Buffer.from(await image.arrayBuffer()), expected);
        assert.match(details.photos[0].rawText, /시연용 예시 텍스트/); assert.match(details.summary.text, /사진과 내용이 다를 수 있습니다/);
      } else {
        const at = encodeURIComponent(metadata.demoClock);
        const current = await (await fetch(`${base}/api/semesters/sem_2026_2/current-class?at=${at}`)).json();
        assert.equal(current.status, 'matched'); assert.equal(current.course.id, 'course_number_theory'); assert.equal(current.sessionPhotoCount, 0);
        assert.equal(metadata.photoCount, 41); assert.equal(details.photoCount, 3); assert.equal(details.summary.status, 'not_generated'); assert.deepEqual(details.recordedDates, ['2026-12-16']);
        assert.equal((await (await fetch(`${base}/api/semesters/sem_2026_2/current-class?at=${encodeURIComponent('2026-12-20T23:58:59+09:00')}`)).json()).status, 'matched');
        assert.equal((await (await fetch(`${base}/api/semesters/sem_2026_2/current-class?at=${encodeURIComponent('2026-12-20T23:59:00+09:00')}`)).json()).status, 'needs_manual_selection');
      }
    }
  } finally {
    for (const child of servers) { child.kill(); if (child.exitCode === null) await once(child, 'exit'); }
    await rm(root, { recursive: true, force: true });
  }
});
