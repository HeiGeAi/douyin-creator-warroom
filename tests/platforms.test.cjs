const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

const core = readFileSync(join(__dirname, '../assets/app-core.js'), 'utf8');
const start = Date.parse('2026-12-01T00:00:00+08:00') / 1000;

function loadWork(...rows) {
  const videos = rows.map(([platform, hour, status], i) => ({
    id: 'P' + i, work_id: 'W1', platform, status, t: start + hour * 3600, view: 10 + i,
  }));
  const window = { DY_DATA: { meta: { fetchedAt: start * 1000 }, videos } };
  runInNewContext(core, { window });
  return window.T;
}

test('work coverage and ring retain both posts, their IDs and their metrics', () => {
  const T = loadWork(['douyin', 0], ['douyin', 1]);
  const work = T.workById('W1');
  T.currentList();
  assert.deepEqual(Array.from(work.posts, p => p.id), ['P0', 'P1']);
  assert.deepEqual(Array.from(work.platforms), ['douyin']);
  const stats = T.workStats(work, 'latest');
  const ring = T.ringData(work, 'view', 'latest');
  assert.deepEqual([stats.posts, stats.platforms, ring.platforms], [2, 1, 1]);
  assert.equal(ring.segs.find(s => s.key === 'douyin').value, 21);
  T.state.dim = 'platform';
  const row = T.platformBreakdown(T.currentList()).find(r => r.key === 'douyin');
  assert.deepEqual([row.works, row.posts, row.views], [1, 2, 21]);
});

test('one platform within an hour does not conflict, even with a deleted cross-post', () => {
  const T = loadWork(['douyin', 0], ['douyin', 1], ['xhs', 2, 'deleted']);
  assert.equal(T.conflictOfWork('W1'), null);
  assert.equal(T.conflictGroups().length, 0);
});

test('two different platforms conflict at 24 hours but not one second later', () => {
  const T = loadWork(['douyin', 0], ['xhs', 24]);
  const c = T.conflictOfWork('W1');
  assert.deepEqual([c.count, c.level, c.label], [2, 'yellow', '同步发布']);
  T.D.videos[1].t++;
  T.rebuild();
  assert.equal(T.conflictGroups().length, 0);
});

test('duplicate posts stay in the window but only distinct platforms set severity', () => {
  const T = loadWork(['douyin', 0], ['xhs', 2], ['douyin', 1], ['xhs', 3]);
  assert.equal(T.conflictGroups().length, 1);
  const c = T.conflictOfWork('W1');
  assert.deepEqual([c.posts.length, c.count, c.level], [4, 2, 'yellow']);
  assert.match(c.text, /2 个平台/);
  T.D.videos[3].platform = 'channels';
  T.rebuild();
  const multi = T.conflictOfWork('W1');
  assert.deepEqual([multi.count, multi.level, multi.label], [3, 'red', '多平台同步']);
});

test('a later post can start a new 24-hour window even if its platform appeared earlier', () => {
  const T = loadWork(['douyin', 0], ['douyin', 23], ['xhs', 25], ['douyin', 72], ['xhs', 73]);
  const groups = T.conflictGroups();
  assert.deepEqual(Array.from(groups, c => [(c.start - start) / 3600, c.count]), [[72, 2], [23, 2]]);
  assert.equal(T.conflictDays()[T.fmtDate(start + 72 * 3600)], 1);
});

test('the 0.85 threshold only marks the candidate and never changes the works or audit', () => {
  const T = loadWork(['douyin', 0], ['douyin', 1]);
  const a = T.D.works[0];
  Object.assign(a, { title: '示例作品', cover_hash: '0123456789abcdef', dur: 10000 });
  T.D.works.push({ ...a, work_id: 'W2', dur: 12000 });
  T.D.videos[1].work_id = 'W2';
  T.rebuild();
  const [candidate] = T.mergeCandidates();
  assert.equal(candidate.score, 0.85);
  assert.equal(candidate.highSimilarity, true);
  assert.equal(T.works.length, 2);
  assert.equal(T.audit().length, 0);
});
