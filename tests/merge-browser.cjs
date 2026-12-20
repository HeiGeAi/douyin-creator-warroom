const assert = require('node:assert/strict');
const { join } = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

for (const file of ['index.html', '抖音创作者作战室-演示版.html']) {
  test(file, async (t) => {
    const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Shanghai' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, route => route.abort());
    const open = () => page.goto(pathToFileURL(join(__dirname, '..', file)).href);
    const pair = page.locator('[data-merge-pair]').first();

    await t.test('merging the first demo pair keeps two records and shows one platform', async () => {
      await open();
      await page.locator('#mergeCandBtn').click();
      assert.equal(await pair.getAttribute('data-merge-pair'), 'W0033|W0034');
      await pair.click();
      await page.locator('#mergeClose').click();
      assert.equal(await page.locator('.work-plats').textContent(), '抖音');
      assert.equal(await page.locator('.posts-wrap tbody tr').count(), 2);
      assert.equal(await page.locator('.diag-item b').first().textContent(), '平台覆盖 1 个');
      assert.equal(await page.locator('.ring-wrap text').first().textContent(), '1 个平台');
      const arc = page.locator('.ring-wrap path:not([stroke-dasharray])');
      assert.ok(await arc.evaluate(p => p.getTotalLength() > Math.PI * p.getBBox().width / 2));
      assert.match(await page.locator('[data-id="W0033"] .rmeta').textContent(), /1 平台/);
      assert.equal(await page.locator('#selTitle').textContent(), await page.evaluate(() => T.shorten(T.workById('W0033').title, 26)));
      await page.locator('#q').fill('同一作品发五个平台后的排名失真');
      assert.match(await page.locator('#syncMeta').textContent(), /1 个作品 · 2 条发布记录 · 1 个平台/);
      assert.match(await page.locator('#stageMetric').textContent(), /1 个平台/);
      await page.evaluate(() => {
        const posts = T.D.videos.filter(p => p.work_id === 'W0033');
        posts[1].t = posts[0].t + 3600;
        T.rebuild();
        UI.render();
      });
      assert.equal(await page.evaluate(() => T.conflictOfWork('W0033')), null);
      assert.match(await page.locator('.diag-list').textContent(), /未命中 24 小时内多平台同步规则/);
    });

    await t.test('even a perfect match requires manual confirmation before merging', async () => {
      await open();
      const counts = () => page.evaluate(() => [T.works.length, T.audit().length]);
      const [works, audits] = await counts();
      await page.evaluate(() => {
        const a = T.D.works.find(w => w.work_id === 'W0033');
        const b = T.D.works.find(w => w.work_id === 'W0034');
        for (const key of ['title', 'content_type', 'cover_hash', 'dur', 'first_at']) b[key] = a[key];
        T.rebuild();
        UI.render();
      });
      await page.locator('#mergeCandBtn').click();
      assert.deepEqual(await counts(), [works, audits]);
      assert.match(await page.locator('#mergeMeta').textContent(), /人工确认.*不会自动合并/);
      assert.match(await page.locator('#mergeBody .sec-hint').textContent(), /0\.60.*候选.*0\.85/);
      assert.match(await page.locator('.cand-row').first().textContent(), /1\.000.*高相似候选/);
      assert.equal(await pair.getAttribute('data-merge-pair'), 'W0033|W0034');
      await pair.click();
      assert.deepEqual(await counts(), [works - 1, audits + 1]);
    });
    assert.deepEqual(errors, []);
  });
}
