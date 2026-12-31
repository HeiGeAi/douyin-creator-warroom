const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseCSV } = require('../assets/csv-import.js');

test('the shipped example keeps every duration and date in source order', () => {
  const rows = parseCSV(readFileSync(join(__dirname, '../examples/sample-import.csv'), 'utf8'));
  assert.deepEqual(rows.map((r) => r.dur), [112000, 98000, 135000, 80000, 105000, 86000, 124000, 92000, 118000, 75000]);
  assert.equal(new Set(rows.map((r) => r.t)).size, 10);
  assert.equal(rows[0].t, Date.parse('2026-11-26T00:00:00+08:00') / 1000);
});

test('quoted CSV, TSV and semicolon exports preserve a complete title and the following columns', () => {
  for (const separator of [',', ';', '\t']) {
    const header = ['"标题"', '日期', '播放量', '完播率'].join(separator);
    const line = ['"B,C;\t""AI""\r\n下一行"', '2026-11-26', '"9,000"', '0.5%'].join(separator);
    const [r] = parseCSV('\uFEFF' + header + '\r\n' + line + '\r\n\r\n');
    assert.equal(r.title, 'B,C;\t"AI"\n下一行');
    assert.equal(r.view, 9000);
    assert.equal(r.comp, 0.005);
  }
  assert.equal(parseCSV('title,date,view\nB;C,2026-11-26,9000')[0].title, 'B;C');
});

test('explicit percentages always divide by 100; decimals stay fractions', () => {
  const rows = parseCSV('title,date,view,c2,c5,comp\nA,2026-11-26,0,0.5%,1%,0.31\nB,2026-11-26,2,31,1,100％');
  assert.deepEqual(rows.map((r) => [r.c2, r.c5, r.comp]), [[0.005, 0.01, 0.31], [0.31, 1, 1]]);
});

test('numeric durations are milliseconds, including short clips, and timestamps retain their zone', () => {
  const times = ['2026-11-26', '1795622400', '1795622400000', '2026-11-25T16:00:00Z', '2026-11-26 00:00:00+08:00'];
  const durations = ['1', '1000', '0:59.5', '1:02:03', '112000'];
  const rows = parseCSV('biaoti,shijian,bofang,shichang\n' + times.map((date, i) => ['A', date, '42', durations[i]].join(',')).join('\n'));
  assert.deepEqual(rows.map((r) => r.dur), [1, 1000, 59500, 3723000, 112000]);
  assert.equal(new Set(rows.map((r) => r.t)).size, 1);
  assert.equal(rows[0].t, 1795622400);
  assert.equal(rows[0].comp, null);
});

test('rejects broken records with the starting physical line number, including after a quoted newline', () => {
  const header = 'title,date,view,c2,dur\r\n"A\r\nB",2026-11-26,4,0.1,3000\r\n';
  for (const row of [
    'incomplete,2026-11-26,10', '"unfinished,2026-11-26,1,,', 'bad"x,2026-11-26,1,,',
    '"ok"x,2026-11-26,1,,', ',2026-11-26,1,,', 'bad,2026-02-29,1,,',
    'bad,,1,,', 'bad,2026-11-26,,,', 'bad,2026-11-26,-1,,', 'bad,2026-11-26,123oops,,',
    'bad,2026-11-26,1,-0.1%,', 'bad,2026-11-26,1,101%,', 'bad,2026-11-26,1,0.5%oops,',
    'bad,2026-11-26,1,,1:60', 'bad,2026-11-26,1,,-1', 'bad,2026-11-26,1,,1:2:3:4',
  ]) assert.throws(() => parseCSV(header + row), /第\s*4\s*行/, row);
});

test('rejects incomplete headers and empty tables', () => {
  for (const input of ['', 'title,date,view', 'title,date\nA,2026-11-26', 'title,date,view,view\nA,2026-11-26,0,1']) {
    assert.throws(() => parseCSV(input));
  }
});

test('quoted edge whitespace is part of the title, but whitespace alone is not a title', () => {
  const [row] = parseCSV('title,date,view\n"  标题,含逗号\n",2026-11-26,9000');
  assert.equal(row.title, '  标题,含逗号\n');
  assert.throws(() => parseCSV('title,date,view\n"  ",2026-11-26,9000'), /第\s*2\s*行/);
});

test('counts are safe integers, including optional metrics', () => {
  for (const key of ['view', 'like', 'cmt', 'fav', 'shr', 'sub', 'home']) {
    for (const cell of ['1.5', '9'.repeat(307), '0.' + '0'.repeat(330) + '1']) {
      const extra = key === 'view' ? '' : ',' + key;
      const prefix = key === 'view' ? '' : '1,';
      const text = 'title,date,view' + extra + '\nA,2026-12-23,' + prefix + cell;
      assert.throws(() => parseCSV(text), /第 2 行/, key + ' ' + cell);
    }
  }
  const [row] = parseCSV('title,date,view,avg,like\nA,2026-12-23,1,2.5,0');
  assert.equal(row.avg, 2.5);
  assert.equal(row.like, 0);
});
