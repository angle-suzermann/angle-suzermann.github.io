/* Режим учителя на устройстве (30.12.2026): глаз вписывает ключ в поле без ввода, с зелёной подсветкой,
   в классных и домашних работах; без флага — прежнее поведение; в тестах глаза нет.
   Запуск: CHROMIUM_PATH=... node docs/tests/ws-teacher-device.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const WX = fs.readFileSync(path.resolve('assets/ws-extras.js'), 'utf8');
const page = (type, kind) => `<!doctype html><meta charset="utf-8"><meta name="ws:type" content="${type}"><meta name="ws:kind" content="${kind}">
<input id="gap" data-answer="correct|right"><select id="sel" data-ans="b"><option value="">Choose</option><option value="a">Wrong</option><option value="b">Right</option></select>
<div id="group" data-correct="b"><button type="button" data-val="a">A</button><button type="button" data-val="b">B</button></div>
<div id="m" data-total-pairs="2"><span data-id="1">cat</span><span data-id="2">dog</span><span data-id="1">кот</span><span data-id="2">пёс</span></div>
<script>window.ev=[];document.addEventListener('input',e=>ev.push('input:'+e.target.id));</script><script>${WX}</script>`;
(async () => {
  const b = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : { channel: 'msedge' }) });
  try {
    for (const width of [390, 1280]) {
      const ctx = await b.newContext({ viewport: { width, height: 900 }, hasTouch: width < 600 });
      await ctx.route('**/*', r => {
        const u = r.request().url(); if (!u.startsWith('https://t.test/')) return r.abort();
        const [type, kind] = u.includes('/test/') ? ['test', 'homework'] : u.includes('/hw/') ? ['worksheet', 'homework'] : ['worksheet', 'classwork'];
        r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: page(type, kind) });
      });
      const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
      // ученик: домашка без глаза, классная — «сначала свой ответ»
      await p.goto('https://t.test/hw/'); await p.waitForTimeout(500);
      assert.equal(await p.locator('.reveal-btn-sm').count(), 0);
      await p.goto('https://t.test/cw/'); await p.waitForTimeout(500);
      await p.locator('#gap + button').click();
      assert.equal(await p.locator('#gap').inputValue(), '');
      assert.match(await p.locator('.angle-answer-preview').innerText(), /Сначала введи/);
      // учитель: флаг устройства
      await p.evaluate(() => localStorage.setItem('angle_teacher_device', 'vika-sx9jg9'));
      for (const where of ['cw', 'hw']) {
        await p.goto('https://t.test/' + where + '/'); await p.waitForTimeout(500);
        assert.ok(await p.locator('.reveal-btn-sm.is-teacher').count() >= 4, where + ' teacher eyes');
        await p.locator('#gap + button').click();
        assert.equal(await p.locator('#gap').inputValue(), 'correct');
        assert.ok(await p.locator('#gap').evaluate(e => e.classList.contains('reveal-filled') && getComputedStyle(e).backgroundColor === 'rgb(232, 247, 238)'));
        assert.ok(!(await p.locator('#gap').evaluate(e => e.classList.contains('ws-locked'))));
        await p.locator('#gap').fill('typed again'); assert.equal(await p.locator('#gap').inputValue(), 'typed again');
        await p.locator('#sel + button').click(); assert.equal(await p.locator('#sel').inputValue(), 'b');
        await p.locator('#group + button').click(); assert.ok(await p.locator('#group [data-val="b"]').evaluate(e => e.classList.contains('reveal-correct')));
        await p.locator('#m').locator('xpath=preceding-sibling::div[1]//button').click();
        assert.equal(await p.locator('#m .matched-correct').count(), 4);
        assert.equal(await p.locator('.angle-answer-preview:not([hidden])').count(), 0);
      }
      await p.goto('https://t.test/test/'); await p.waitForTimeout(500);
      assert.equal(await p.locator('.reveal-btn-sm').count(), 0, 'no eyes in tests');
      // ссылка ?teacher= без флага
      await p.evaluate(() => localStorage.removeItem('angle_teacher_device'));
      await p.goto('https://t.test/hw/?teacher=vika-sx9jg9'); await p.waitForTimeout(500);
      assert.ok(await p.locator('.reveal-btn-sm.is-teacher').count() >= 4);
      await p.goto('https://t.test/hw/?teacher=wrong'); await p.waitForTimeout(500);
      assert.equal(await p.locator('.reveal-btn-sm').count(), 0);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    console.log('PASS: teacher device fills key in field (green) without input in classwork and homework, no lock, no eyes in tests; students unchanged; mobile and desktop.');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
