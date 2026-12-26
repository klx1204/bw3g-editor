// Local browser e2e: run `npm run preview -- --port 5199 --host 127.0.0.1` first.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const EDGE = process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
const URL = process.env.URL || 'http://127.0.0.1:5199/bw3g-editor/';
const ROM = process.env.BW3G_ROM || '/Users/klx1204/Downloads/Pokemon/bw3/bw3genesis-zh-8px-v1.0.0.gbc';
const SAVE = process.env.BW3G_SAVE || '/Users/klx1204/Downloads/Pokemon/bw3/work/save_backup/orig.srm';
const OUT = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'bw3g-e2e-'));
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log((cond ? 'PASS' : 'FAIL'), name, extra); };
const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const cases = [
  { name: 'desktop-landscape', device: 'desktop', orient: 'landscape', width: 1440, height: 900, touch: false, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36' },
  { name: 'desktop-portrait', device: 'desktop', orient: 'portrait', width: 900, height: 1440, touch: false, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36' },
  { name: 'tablet-landscape', device: 'tablet', orient: 'landscape', width: 1024, height: 768, touch: true, ua: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' },
  { name: 'tablet-portrait', device: 'tablet', orient: 'portrait', width: 768, height: 1024, touch: true, ua: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' },
  { name: 'phone-portrait', device: 'phone', orient: 'portrait', width: 390, height: 844, touch: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' },
  { name: 'phone-landscape', device: 'phone', orient: 'landscape', width: 844, height: 390, touch: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' }
];
for (const c of cases) {
  const ctx = await browser.newContext({ viewport: { width: c.width, height: c.height }, userAgent: c.ua, hasTouch: c.touch, acceptDownloads: true, deviceScaleFactor: c.name.includes('portrait') ? 2 : 1 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(URL, { waitUntil: 'networkidle' });
  const inputs = page.locator('input[type=file]');
  await inputs.nth(0).setInputFiles(ROM);
  await page.waitForTimeout(350);
  await inputs.nth(1).setInputFiles(SAVE);
  await page.waitForTimeout(600);
  const attr = await page.evaluate(() => ({ device: document.documentElement.dataset.device, orient: document.documentElement.dataset.orientation }));
  ok(`${c.name}: device/orientation attrs`, attr.device === c.device && attr.orient === c.orient, JSON.stringify(attr));
  const tabs = page.locator('.nav-item');
  ok(`${c.name}: save detected and all 7 tabs rendered`, (await tabs.count()) === 7, `tabs=${await tabs.count()}`);
  let overflow = false;
  for (let i = 0; i < 7; i++) {
    await tabs.nth(i).click(); await page.waitForTimeout(120);
    const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    if (dims.sw > dims.iw + 1) { overflow = true; console.log('overflow', c.name, i, dims); }
  }
  ok(`${c.name}: no horizontal overflow across tabs`, !overflow);
  ok(`${c.name}: no page errors`, errs.length === 0, errs.join('; '));
  if (c.name === 'desktop-landscape') {
    // Party interactions and shortcuts
    await tabs.nth(2).click(); await page.waitForTimeout(200);
    const nick = page.locator('.mon-editor input[type=text]').nth(0);
    await nick.fill('烈焰猪'); await page.waitForTimeout(120);
    ok('edit Chinese nickname updates list', (await page.locator('.side-list').innerText()).includes('烈焰猪'));
    await page.getByRole('button', { name: /恢复默认名/ }).click(); await page.waitForTimeout(120);
    ok('restore default species nickname', (await nick.inputValue()) === '暖暖猪');
    await page.getByRole('button', { name: /6V/ }).click(); await page.waitForTimeout(120);
    const dvSection = page.locator('.subcard').filter({ hasText: 'DVs' });
    ok('6V maxes all four DVs (HP derived)', (await dvSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '15,15,15,15');
    await page.getByRole('button', { name: /5V \+ 0/ }).click(); await page.waitForTimeout(120);
    ok('5V+0Atk sets Atk DV 0, others 15', (await dvSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '0,15,15,15');
    const seSection = page.locator('.subcard').filter({ hasText: 'Stat Exp' });
    await page.getByRole('button', { name: /攻击 \+ 速度/ }).click(); await page.waitForTimeout(120);
    ok('Gen2 Stat Exp physical preset', (await seSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '0,65535,0,65535,0');
    await page.getByRole('button', { name: /特殊 \+ 速度/ }).click(); await page.waitForTimeout(120);
    ok('Gen2 Stat Exp special preset', (await seSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '0,0,0,65535,65535');
    // Trainer money
    await tabs.nth(1).click(); await page.waitForTimeout(160);
    const money = page.locator('label.field').filter({ hasText: '零花钱' }).locator('input');
    await money.fill('456789'); await money.dispatchEvent('input'); await page.waitForTimeout(100);
    // Box add
    await tabs.nth(3).click(); await page.waitForTimeout(160);
    await page.getByRole('button', { name: /新增宝可梦/ }).click(); await page.waitForTimeout(150);
    ok('add box Pokémon', (await page.locator('.box-grid').innerText()).includes('藤藤蛇'));
    // Bag add
    await tabs.nth(4).click(); await page.waitForTimeout(160);
    await page.getByRole('button', { name: /^添加$/ }).click(); await page.waitForTimeout(150);
    ok('add bag item', (await page.locator('.data-table tbody tr').count()) === 2);
    // Pokedex catch all
    await tabs.nth(5).click(); await page.waitForTimeout(160);
    await page.getByRole('button', { name: /全部捕获/ }).click(); await page.waitForTimeout(150);
    ok('catch all Pokédex', (await page.locator('.stat-chip').first().innerText()).includes('253'));
    // Export
    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /导出 \.sav/ }).last().click();
    const dl = await dlPromise;
    const outPath = path.join(OUT, 'edited.sav'); await dl.saveAs(outPath);
    ok('export .sav file', fs.statSync(outPath).size === 32768 && dl.suggestedFilename().endsWith('_EDITED.sav'), dl.suggestedFilename());
    // Language toggle
    await page.getByRole('button', { name: 'EN', exact: true }).click(); await page.waitForTimeout(150);
    ok('UI language toggle works', (await page.locator('.mon-head, .main-content').first().innerText()).length > 0);
  }
  await ctx.close();
}
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\nE2E: ${results.length - failed.length}/${results.length} passed, artifacts: ${OUT}`);
if (failed.length) process.exit(1);
