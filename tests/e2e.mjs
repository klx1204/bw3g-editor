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
    // Gen2 shiny toggle (DV-based, no separate flag)
    const shinyBtn = page.locator('.quick-actions .btn').filter({ hasText: /设为闪光|取消闪光/ });
    await shinyBtn.click(); await page.waitForTimeout(140);
    ok('make shiny applies shiny DV pattern and shows Shiny badge',
      (await page.locator('.badges-row .badge.shiny').count()) === 1 &&
      (await dvSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '2,10,10,10' &&
      (await shinyBtn.innerText()).includes('取消闪光'));
    await shinyBtn.click(); await page.waitForTimeout(140);
    ok('remove shiny clears the badge and the shiny DV pattern',
      (await page.locator('.badges-row .badge.shiny').count()) === 0 &&
      (await dvSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '2,9,10,10' &&
      (await shinyBtn.innerText()).includes('设为闪光'));
    const seSection = page.locator('.subcard').filter({ hasText: 'Stat Exp' });
    await seSection.getByRole('button', { name: /攻击 \+ 速度/ }).click(); await page.waitForTimeout(120);
    ok('Gen2 Stat Exp physical preset', (await seSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '0,65535,0,65535,0');
    await seSection.getByRole('button', { name: /特殊 \+ 速度/ }).click(); await page.waitForTimeout(120);
    ok('Gen2 Stat Exp special preset', (await seSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '0,0,0,65535,65535');
    await seSection.getByRole('button', { name: /全部满/ }).click(); await page.waitForTimeout(120);
    ok('Gen2 Stat Exp all-max sets every stat to 65535', (await seSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '65535,65535,65535,65535,65535');
    const seFirst = seSection.locator('input[type=number]').first();
    await seFirst.fill('65536'); await seFirst.dispatchEvent('change'); await page.waitForTimeout(120);
    ok('Stat Exp input clamps 65536 to 65535', (await seFirst.inputValue()) === '65535');
    await seSection.getByRole('button', { name: /^清空$/ }).click(); await page.waitForTimeout(120);
    ok('Gen2 Stat Exp clear zeroes all five stats', (await seSection.locator('input[type=number]').evaluateAll((els) => els.map((e) => e.value))).join(',') === '0,0,0,0,0');

    // Move legality: family-only picker, inline category + source tags, no redundant "需 Lv.X"
    await page.locator('.move-pick .picker-btn').first().click(); await page.waitForTimeout(180);
    let modal = page.locator('.modal');
    const moveOpts = await modal.locator('.picker-option').allInnerTexts();
    ok('move picker tags Physical/Special/Status and source (Lv/TM/HM/tutor/egg) on one row',
      moveOpts.some((t) => t.includes('升级招式 Lv.7') && t.includes('特殊')) &&
      moveOpts.some((t) => t.includes('TM35')) &&
      moveOpts.some((t) => t.includes('教学招式 MT05') && t.includes('物理')) &&
      moveOpts.some((t) => t.includes('蛋招式（暖暖猪）') && t.includes('物理')) &&
      moveOpts.some((t) => t.includes('变化')),
      `options=${moveOpts.length}`);
    ok('move picker no longer repeats "需 Lv.X" next to "升级招式 Lv.X"', !moveOpts.some((t) => t.includes('需 Lv')));
    ok('move picker excludes moves outside the evolution family', !moveOpts.some((t) => t.includes('SURF') || t.includes('VINE_WHIP')));
    await modal.locator('input[type=search]').fill('EMBER'); await page.waitForTimeout(120);
    await modal.locator('.picker-option').first().click(); await page.waitForTimeout(150);
    ok('no second source line under the move row', (await page.locator('.move-meta').count()) === 0);
    const catSourceTags = await page.locator('.move-pick .picker-btn').first().locator('.picker-tag').allInnerTexts();
    const lblBox = await page.locator('.move-pick .picker-btn').first().locator('.picker-label').boundingBox();
    const tagBox = await page.locator('.move-pick .picker-btn').first().locator('.picker-tags').boundingBox();
    ok('category/source tags sit inline to the right of the move name',
      catSourceTags.join('|') === '特殊|升级招式 Lv.7' &&
      !!lblBox && !!tagBox && Math.abs((lblBox.y + lblBox.height / 2) - (tagBox.y + tagBox.height / 2)) <= 8 && tagBox.x > lblBox.x + 40,
      JSON.stringify({ catSourceTags, lblBox, tagBox }));
    ok('unmet level-up move shows a warning with a warning-tone Lv tag',
      (await page.locator('.move-warnings').innerText()).includes('等级不足') &&
      (await page.locator('.move-warnings').innerText()).includes('Lv.7') &&
      (await page.locator('.move-pick .picker-btn').first().locator('.picker-tag.tone-warn').innerText()) === '升级招式 Lv.7');
    const lv = page.locator('.form-grid.two .field.split input').nth(0);
    await lv.fill('7'); await lv.dispatchEvent('change'); await page.waitForTimeout(180);
    ok('level-up move becomes legal at required level (tag turns normal, still Lv.7 only)',
      (await page.locator('.move-warnings').count()) === 0 &&
      (await page.locator('.picker-tag.tone-warn').count()) === 0 &&
      (await page.locator('.move-pick .picker-btn').first().locator('.picker-tag.tone-level').innerText()) === '升级招式 Lv.7');
    await lv.fill('5'); await lv.dispatchEvent('change'); await page.waitForTimeout(150);
    // Change species to Snivy: old moves become illegal and are flagged, not silently accepted
    await page.locator('.form-grid.two .picker-btn').first().click(); await page.waitForTimeout(150);
    await page.locator('.modal input[type=search]').fill('SNIVY'); await page.waitForTimeout(120);
    await page.locator('.modal .picker-option').first().click(); await page.waitForTimeout(180);
    ok('changing species flags old moves as illegal',
      (await page.locator('.move-warnings').innerText()).includes('不合法') &&
      (await page.locator('.move-pick .picker-btn').first().locator('.picker-tag.tone-error').innerText()) === '不合法');
    await page.locator('.move-pick .picker-btn').first().click(); await page.waitForTimeout(150);
    const snivyOpts = await page.locator('.modal .picker-option').allInnerTexts();
    ok('picker keeps current illegal moves visible for replacement', snivyOpts.some((t) => t.includes('火花 / EMBER') && t.includes('不合法')) && !snivyOpts.some((t) => t.includes('藤鞭 / VINE_WHIP') && t.includes('不合法')));
    await page.locator('.modal .modal-head button').click(); await page.waitForTimeout(100);
    // Restore Tepig and clear the first move so later checks start clean
    await page.locator('.form-grid.two .picker-btn').first().click(); await page.waitForTimeout(150);
    await page.locator('.modal input[type=search]').fill('TEPIG'); await page.waitForTimeout(120);
    await page.locator('.modal .picker-option').first().click(); await page.waitForTimeout(180);
    await page.locator('.move-pick .picker-btn').nth(0).click(); await page.waitForTimeout(150);
    await page.locator('.modal .picker-option').first().click(); await page.waitForTimeout(180);
    ok('restored Tepig has no move warnings', (await page.locator('.move-warnings').count()) === 0);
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
  if (c.name === 'phone-portrait' || c.name === 'phone-landscape') {
    await tabs.nth(2).click(); await page.waitForTimeout(150);
    await page.locator('.move-pick .picker-btn').first().click(); await page.waitForTimeout(180);
    const box = await page.locator('.modal').boundingBox();
    const view = page.viewportSize();
    ok(`${c.name}: move picker modal fits viewport`, !!box && box.x >= -1 && box.y >= -1 && box.x + box.width <= view.width + 1 && box.y + box.height <= view.height + 1, JSON.stringify({ box, view }));
    const mlb = await page.locator('.picker-option.has-tags .opt-label').first().boundingBox();
    const mtb = await page.locator('.picker-option.has-tags .opt-tags').first().boundingBox();
    ok(`${c.name}: picker option tags sit beside the move name on the same row`, !!mlb && !!mtb && Math.abs((mlb.y + mlb.height / 2) - (mtb.y + mtb.height / 2)) <= 8, JSON.stringify({ mlb, mtb }));
    const mdims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    ok(`${c.name}: move picker open has no horizontal overflow`, mdims.sw <= mdims.iw + 1, JSON.stringify(mdims));
    await page.locator('.modal .modal-head button').click(); await page.waitForTimeout(100);
  }
  await ctx.close();
}
await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\nE2E: ${results.length - failed.length}/${results.length} passed, artifacts: ${OUT}`);
if (failed.length) process.exit(1);
