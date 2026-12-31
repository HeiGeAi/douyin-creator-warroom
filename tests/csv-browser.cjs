// Run with node --test tests/csv-browser.cjs and a local Playwright Chromium.
const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = join(__dirname, '..');
const demo = readFileSync(join(root, 'examples/sample-import.csv'), 'utf8');
const oldFile = 'title,date,view\nold-file-long-name,2026-11-26,654321';
const replacement = 'title,date,view\nnew,2026-11-25,22';
const input = '#csvMd';

for (const file of ['抖音创作者作战室-演示版.html', 'index.html']) {
  test(file, async (t) => {
    const browser = await chromium.launch({ headless: true, args: ['--disable-webgl'], executablePath: process.env.CHROME_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: 'UTC' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/^https?:/, (r) => r.abort());
    await page.goto(pathToFileURL(join(root, file)).href, { waitUntil: 'load' });
    const click = (id) => page.evaluate((name) => document.getElementById(name).click(), id);
    const paste = (text) => page.locator(input).fill(text, { timeout: 4000 });
    const upload = (text, name = 'demo.csv') => page.locator('#csvFile').setInputFiles({
      name, mimeType: 'text/csv', buffer: Buffer.from(text),
    });
    const waitForText = (text) => page.waitForFunction((part) => document.querySelector('#csvMd').value.includes(part),
      text, { timeout: 4000 });
    const records = () => page.evaluate(() => {
      const T = window.T;
      return T.videos.filter((v) => v.imported)
        .map(({ title, view, dur, c2, c5, comp, t }) => ({ title, view, dur, c2, c5, comp, t }));
    });
    const sizes = () => page.evaluate(() => {
      const T = window.T;
      return [T.videos.length, T.statVideos.length, T.base.n];
    });
    const open = async () => { await click('csvClose'); await click('csvBtn'); };
    const submit = () => click('csvDo');

    await t.test('all ten dates and durations survive the sample import', async () => {
      await open(); await paste(demo); await submit();
      const rows = (await records()).sort((a, b) => b.t - a.t);
      assert.equal(rows.length, 10);
      assert.deepEqual(rows.map((r) => r.dur), [112000, 98000, 135000, 80000, 105000, 86000, 124000, 92000, 118000, 75000]);
      assert.equal(new Set(rows.map((r) => r.t)).size, 10);
    });
    await t.test('quoted delimiters, doubled quotes, multiline titles and small percentages', async () => {
      await open();
      await paste('title,date,view,c2,c5,comp,dur\n"B,C;""Q""\nD",2026-11-26,9000,0.5%,1%,31%,1000');
      await submit();
      const item = (await records()).find((v) => v.title === 'B,C;"Q"\nD');
      assert.ok(item);
      assert.deepEqual([item.view, item.c2, item.c5, item.comp, item.dur], [9000, 0.005, 0.01, 0.31, 1000]);
      const display = await page.evaluate(() => window.T.rebuild ? window.T.fmtDur(1000) : window.T.fmtDur(1));
      assert.equal(display, '0:01');
    });
    await t.test('closing a file then pasting a shorter table imports only 22 views', async () => {
      await open(); await upload(oldFile); await waitForText('old-file-long-name');
      await open(); await paste(replacement); await submit();
      const rows = await records();
      assert.ok(rows.some((r) => r.title === 'new' && r.view === 22));
      assert.ok(!rows.some((r) => r.view === 654321));
    });
    await t.test('clearing the input or submitting a malformed row never changes the dashboard', async () => {
      const before = await sizes();
      await open(); await upload(oldFile); await waitForText('old-file-long-name');
      await paste(''); await submit();
      assert.deepEqual(await sizes(), before);
      await open(); await paste(replacement + '\nbroken,2026-11-26,123,456'); await submit();
      assert.deepEqual(await sizes(), before);
      assert.match(await page.locator('#toast').textContent(), /第\s*3\s*行/);
      await paste(replacement + '\nbroken,2026-02-29,123'); await submit();
      assert.deepEqual(await sizes(), before);
    });
    await t.test('a long file can be edited down and reselected in full', async () => {
      const longText = 'title,date,view,notes\nfile,2026-10-20,5678,' + 'x'.repeat(3100) + '\ntail,2026-10-19,5679,end';
      await open(); await upload(longText); await waitForText('file,2026');
      assert.equal(await page.locator(input).inputValue(), longText);
      await paste('title,date,view\nedited,2026-10-20,23'); await submit();
      const rows = await records();
      assert.ok(rows.some((r) => r.title === 'edited' && r.view === 23));
      assert.ok(!rows.some((r) => r.title === 'tail'));
      await open(); await upload(longText); await waitForText('tail,2026'); await submit();
      assert.ok((await records()).some((r) => r.title === 'tail' && r.view === 5679));
    });
    await t.test('missing and zero percentages stay distinct in the dashboard', async () => {
      for (const rate of ['', '0%']) {
        const title = '<strong>测试标题</strong> ' + (rate || 'empty');
        await open();
        await paste('title,date,view,c2\n' + title + ',2026-11-26,1500,' + rate);
        await submit();
        await page.locator('#q').fill(title);
        const expected = rate ? '0.0%' : '—';
        await page.waitForFunction(([q, value]) => window.T.state.q === q &&
          document.querySelector('.kpi[data-k="c2"] [data-val]').textContent === value, [title, expected], { timeout: 3000 });
        assert.equal(await page.locator('.sel-title strong').count(), 0);
        assert.ok((await page.locator('.sel-title').textContent()).includes(title));
        assert.equal(await page.evaluate(() => window.T.fmtDate(window.T.currentList()[0].t)), '2026-11-26');
      }
      await page.locator('#q').fill('');
      await page.waitForFunction(() => !window.T.state.q);
    });
    await t.test('late reads cannot overwrite a newer file, a paste, or a reopened dialog', async () => {
      await page.evaluate(() => {
        window.reads = [];
        window.FileReader = class {
          readAsText() { window.reads.push(this); }
          abort() {}
        };
      });
      const finish = (i, text) => page.evaluate(([n, result]) => {
        const reader = window.reads[n];
        reader.result = result;
        if (reader.onload) reader.onload();
      }, [i, text]);
      await open(); await upload(oldFile); await upload(replacement, 'short.csv');
      await finish(1, replacement); await finish(0, oldFile);
      assert.equal(await page.locator(input).inputValue(), replacement);
      await upload(oldFile); await paste(replacement); await finish(2, oldFile);
      assert.equal(await page.locator(input).inputValue(), replacement);
      await upload(oldFile); await page.keyboard.press('Escape'); await click('csvBtn'); await finish(3, oldFile);
      assert.equal(await page.locator(input).inputValue(), '');
      assert.equal(await page.locator('#csvFile').inputValue(), '');
      assert.equal(await page.locator('#csvDo').isDisabled(), false);
    });
    await t.test('read failure exposes an error, clears stale text and permits a fresh paste', async () => {
      await open(); await paste(oldFile); await upload(replacement, 'read-failure.csv');
      assert.equal(await page.locator('#csvDo').isDisabled(), true);
      await page.evaluate(() => window.reads.at(-1).onerror());
      assert.equal(await page.locator(input).inputValue(), '');
      assert.equal(await page.locator('#csvDo').isDisabled(), false);
      assert.match(await page.locator('#toast').textContent(), /读取失败/);
      const before = await sizes();
      await paste(replacement); await submit();
      const after = await sizes();
      assert.equal(after[0], before[0] + 1);
      if (before[1] != null) assert.deepEqual(after.slice(1), before.slice(1).map((n) => n + 1));
      assert.ok(!(await records()).some((row) => row.view === 654321));
    });
    await t.test('new publication dates move the dashboard range and report together', async () => {
      await open();
      await paste('title,date,view,c5\nrange-marker-A,2026-12-23,123,55.55%\nrange-marker-B,2026-12-01,90,10%');
      await submit();
      await page.locator('#q').fill('range-marker-');
      await page.waitForFunction(() => window.T.state.q === 'range-marker-');
      await page.evaluate(() => document.querySelector('#rangeSeg [data-range="7"]').click());
      await click('briefBtn');
      assert.equal(await page.evaluate(() => window.T.agg(window.T.currentList()).views), 123);
      assert.match(await page.locator('#briefMd').textContent(), /2026-12-23/);
      assert.match(await page.locator('#briefMd').textContent(), /range-marker-A/);
      assert.doesNotMatch(await page.locator('#briefMd').textContent(), /range-marker-B/);
      await click('briefClose');
    });
    assert.deepEqual(errors, []);
  });
}
