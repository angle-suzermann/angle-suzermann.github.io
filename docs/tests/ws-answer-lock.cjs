/* Защита первоначального результата (24.12.2026): после просмотра ключа ответ ученика зафиксирован.
   Запуск: CHROMIUM_PATH=... node docs/tests/ws-answer-lock.cjs (без CHROMIUM_PATH — msedge). */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const WX = fs.readFileSync(path.resolve('assets/ws-extras.js'), 'utf8');
const PAGE = `<!doctype html><meta charset="utf-8"><meta name="ws:type" content="worksheet"><meta name="ws:kind" content="classwork">
<input id="gap" data-answer="correct"><select id="sel" data-ans="b"><option value="">Choose</option><option value="a">Wrong</option><option value="b">Right</option></select>
<div id="group" data-correct="b"><button type="button" data-val="a">Wrong choice</button><button type="button" data-val="b">Right choice</button></div>
<p class="card"><input class="fib" readonly data-bank="bank" data-accept="Miss|Ms" placeholder="?"></p><div id="bank" class="word-bank"><span data-token="Mrs">Mrs</span><span data-token="Miss">Miss</span></div>
<script>window.events=[];for(const e of ['input','change'])document.addEventListener(e,ev=>events.push(e+':'+ev.target.id));
document.querySelectorAll('#group [data-val]').forEach(b=>b.onclick=()=>{document.querySelectorAll('#group [data-val]').forEach(x=>x.classList.remove('chosen'));b.classList.add('chosen');});
let active=null;const wb=document.querySelector('.fib');wb.onclick=()=>{if(wb.value){document.querySelector('[data-token="'+wb.value+'"]').classList.remove('used');wb.value='';}active=wb;};
document.querySelectorAll('#bank span').forEach(t=>t.onclick=()=>{if(t.classList.contains('used')){wb.value='';t.classList.remove('used');return;}if(!active)return;active.value=t.dataset.token;t.classList.add('used');active=null;});
</script><script>${WX}</script>`;
(async () => {
  const b = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : { channel: 'msedge' }) });
  try {
    for (const width of [390, 1280]) {
      const ctx = await b.newContext({ viewport: { width, height: 900 }, hasTouch: width < 600 });
      await ctx.route('**/*', r => r.request().url().startsWith('https://lock.test/') ? r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }) : r.abort());
      const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
      await p.goto('https://lock.test/ws/'); await p.waitForTimeout(700);
      await p.locator('#gap').fill('mine'); await p.locator('#gap + button').click();
      await p.locator('#gap').click({ force: true }); await p.keyboard.type('XYZ');
      await p.evaluate(() => { const g = document.getElementById('gap'); g.value = 'correct'; g.dispatchEvent(new Event('input', { bubbles: true })); });
      assert.equal(await p.locator('#gap').inputValue(), 'mine'); assert.equal(await p.evaluate(() => document.getElementById('gap').value), 'mine');
      await p.locator('#sel').selectOption('a'); await p.locator('#sel + button').click();
      await p.evaluate(() => { const s = document.getElementById('sel'); s.value = 'b'; s.dispatchEvent(new Event('change', { bubbles: true })); });
      assert.equal(await p.evaluate(() => document.getElementById('sel').value), 'a');
      await p.locator('#group [data-val="a"]').click(); await p.locator('#group + button').click(); await p.locator('#group [data-val="b"]').click({ force: true });
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#group .chosen')].map(o => o.dataset.val)), ['a']);
      await p.locator('.fib').click(); await p.locator('[data-token="Mrs"]').click(); await p.locator('.fib + button').click();
      await p.locator('.fib').click({ force: true }); await p.locator('[data-token="Mrs"]').click({ force: true }); await p.locator('[data-token="Miss"]').click({ force: true });
      assert.equal(await p.locator('.fib').inputValue(), 'Mrs'); assert.equal(await p.locator('[data-token="Mrs"]').getAttribute('class'), 'used');
      assert.equal(Object.keys(await p.evaluate(() => window.ANGLE_KEYVIEW.get())).length, 4);
      await p.reload(); await p.waitForTimeout(700);
      assert.equal(await p.evaluate(() => document.querySelectorAll('.ws-locked,.ws-locked-zone').length), 4);
      await p.evaluate(() => { document.getElementById('gap').value = 'correct'; });
      assert.equal(await p.locator('#gap').inputValue(), 'mine');   // после перезагрузки — ответ ученика, не ключ
      assert.equal(await p.evaluate(() => document.getElementById('sel').value), 'a');
      assert.deepEqual(errors, []); await ctx.close();
    }
    console.log('PASS: after the key is shown the learner answer is fixed (text, select, choice, word bank), not replaced by the key, fixation survives reload; mobile and desktop.');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
