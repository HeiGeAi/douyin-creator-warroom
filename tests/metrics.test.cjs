const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

function load() {
  const context = vm.createContext({ window: {} });
  for (const name of ['data/app-data.js', 'assets/app-core.js']) {
    vm.runInContext(fs.readFileSync(join(__dirname, '..', name), 'utf8'), context);
  }
  return context.window.T;
}

test('China calendar dates are independent of the system time zone', () => {
  const T = load();
  assert.equal(T.fmtDate(1795622400), '2026-11-26');
  assert.equal(T.fmtDateTime(1795622400), '2026-11-26 00:00');
});

test('missing rates receive no grade and real zeros stay in the sample', () => {
  const T = load();
  const empty = { ...T.statVideos[0], c2: null, c5: null, comp: null, avg: null };
  const zero = { ...empty, c2: 0, c5: 0, comp: 0, avg: 0 };
  for (const key of ['c2', 'c5', 'comp', 'avg']) {
    assert.equal(T.agg([empty])[key], null);
    assert.equal(T.agg([empty, zero])[key], 0);
    assert.equal(T.agg([empty, zero])[key + 'n'], 1);
  }
  assert.equal(T.agg([empty]).stay, null);
  assert.equal(T.agg([empty, zero]).stay, 1);
  const report = T.briefing([empty]);
  for (const name of ['平均 2 秒跳出率', '平均 5 秒完播率', '平均整体完播率']) {
    const line = report.split('\n').find((line) => line.includes(name));
    assert.match(line, /\| — \|/);
    assert.doesNotMatch(line, /优于|劣于/);
  }
  assert.match(T.briefing([zero]), /平均 2 秒跳出率 \| 0\.0%/);
});

test('a batch updates rank, counts and derived metrics before diagnosis', () => {
  const T = load();
  const before = { ...T.base };
  const row = { title: '带逗号,作品', t: 1795622400, view: 100, dur: 1200, c5: 0.9, c2: null, comp: null,
                avg: null, like: 3, cmt: 2, fav: 1, shr: 0, sub: 2, home: 1 };
  const [target] = T.importRows([row, ...Array.from({ length: 100 }, () => ({ ...row, c5: 0.99 }))]);
  assert.equal(T.videos[0], target);
  assert.equal(T.base.n, before.n + 101);
  assert.equal(T.statVideos.length, before.n + 101);
  assert.equal(T.base.like, before.like + 303);
  assert.equal(T.base.c2n, before.c2n);
  assert.equal(T.base.c5n, before.c5n + 101);
  assert.equal(T.base.c2, before.c2);
  assert.equal(target.stay, null);
  assert.equal(target.inter, 0.06);
  assert.equal(target.sub10k, 200);
  assert.equal(T.pctile(T.statVideos.map((v) => v.c5).filter(Number.isFinite), 0.75), 0.99);
  assert.doesNotMatch(T.diagnose(target).good.join(''), /前 25%/);
  const [other] = T.importRows([row]);
  assert.notEqual(target.id, other.id);
  assert.equal(T.statVideos.length, before.n + 102);
});

test('duration groups include their upper endpoint and omit missing durations', () => {
  const T = load();
  const durations = [0, 1, 15000, 15001, 30000, 60000, 120000, 120001];
  const groups = T.byDur(durations.map((dur, i) => ({ ...T.videos[0], dur, view: 2 ** i })));
  assert.deepEqual(Array.from(groups, row => row.view), [6, 24, 32, 64, 128]);
});

test('imported dates advance the 7-day cutoff and the last chart bucket is inclusive', () => {
  const T = load();
  const baseline = T.NOW;
  const day = 86400;
  const rows = [30, 14, 2].map((days, i) => ({
    t: baseline + day * days, title: 'cutoff-check', view: 123 + i, like: 0,
  }));
  T.importRows(rows);
  T.state.q = 'cutoff-check';
  T.state.range = '7';
  const actual = T.currentList();
  assert.equal(T.NOW, baseline + 30 * day);
  assert.equal(T.agg(actual).views, 123);
  const series = T.bucketSeries(actual, 'views', T.NOW - 7 * day, T.NOW);
  assert.equal(series.reduce((n, b) => n + b.v, 0), 123);
  assert.match(T.briefing(actual), new RegExp(T.fmtDate(T.NOW)));
  assert.equal(T.D.meta.fetchedAt / 1000, baseline);
});

test('a full-history total equal to the baseline is not higher', () => {
  const T = load();
  T.state.range = 'all';
  const total = T.briefing(T.currentList()).split('\n').find(line => line.includes('总播放量'));
  assert.match(total, /持平/);
});
