const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {channel:'msedge'})});
  try {
    for (const width of [390,1280]) {
      const p=await browser.newPage({viewport:{width,height:900}});
      await p.route('**/*',r=>r.abort());
      await p.setContent(`<meta name="ws:type" content="worksheet"><meta name="ws:kind" content="classwork"><form><input id="gap" data-answer="correct"><input id="built" class="build-out" readonly data-answer="a sentence" value="my sentence"><select id="sel" data-ans="b"><option value="">Choose</option><option value="a">Wrong</option><option value="b">Right</option></select><div id="group" data-correct="b"><button type="button" class="chosen" data-val="a">Wrong choice</button><button type="button" data-val="b">Right choice</button></div><div id="matchContainer" data-total-pairs="2" data-correct-count="1"><button type="button" class="matched-correct" data-id="a">One</button><button type="button" class="matched-correct" data-id="a">1</button><button type="button" data-id="b">Two</button><button type="button" data-id="b">2</button></div></form><script>window.events=[]; for (const e of ['input','change','submit']) document.addEventListener(e,()=>events.push(e)); window.scheduleSave=()=>events.push('save'); window.updateMatchProgress=()=>events.push('match');</script>`);
      await p.addScriptTag({path:path.resolve('assets/ws-extras.js')});
      const preview=p.locator('.angle-answer-preview-text');
      await p.locator('#gap + button').click(); assert.match(await preview.textContent(),/Сначала/); assert.equal(await p.locator('#gap').inputValue(),'');
      await p.locator('#sel').selectOption('a'); await p.locator('#gap').fill('mine');
      await p.evaluate(()=>{events.length=0;});
      await p.locator('#gap + button').click(); assert.match(await preview.textContent(),/mine.*correct/s); assert.equal(await p.locator('#gap').inputValue(),'mine'); assert.equal(await p.evaluate(()=>document.activeElement.id),'gap');
      await p.locator('#built + button').click(); assert.match(await preview.textContent(),/my sentence.*a sentence/s); assert.equal(await p.locator('#built').inputValue(),'my sentence');
      await p.locator('#sel + button').click(); assert.match(await preview.textContent(),/Wrong.*Right/s); assert.equal(await p.locator('#sel').inputValue(),'a');
      await p.locator('#group + button').click(); assert.match(await preview.textContent(),/Wrong choice.*Right choice/s); assert.equal(await p.locator('#group .chosen').getAttribute('data-val'),'a');
      await p.locator('div:has(> .reveal-btn-sm) + #matchContainer').locator('xpath=preceding-sibling::div[1]/button').click(); assert.match(await preview.textContent(),/Two — 2/); assert.equal(await p.locator('#matchContainer').getAttribute('data-correct-count'),'1'); assert.equal(await p.locator('#matchContainer .matched-correct').count(),2);
      assert.deepEqual(await p.evaluate(()=>events),[]); await p.locator('.angle-answer-preview-close').click(); assert.equal(await p.locator('.angle-answer-preview').isVisible(),false);
      for(const kind of ['homework','test']) { const fresh=await browser.newPage({viewport:{width,height:900}}); await fresh.route('**/*',r=>r.abort()); await fresh.setContent(`<meta name="ws:type" content="${kind==='test'?'test':'worksheet'}"><meta name="ws:kind" content="${kind==='test'?'classwork':'homework'}"><input data-answer="correct">`); await fresh.addScriptTag({path:path.resolve('assets/ws-extras.js')}); assert.equal(await fresh.locator('.reveal-btn-sm').count(),0); await fresh.close(); }
      for (const head of ['<meta name="ws:title" content="05. Unit 3 — Grammar (Homework)">','<meta name="ws:title" content="Работа над ошибками · 18.12">']) { const f=await browser.newPage({viewport:{width,height:900}}); await f.route('**/*',r=>r.abort()); await f.setContent(`<meta name="ws:type" content="worksheet">${head}<input data-answer="correct">`); await f.addScriptTag({path:path.resolve('assets/ws-extras.js')}); assert.equal(await f.locator('.reveal-btn-sm').count(),0); await f.close(); }
      await p.close();
    }
    console.log('PASS: classwork answer previews preserve typed answers, choices, readonly gaps, matching and do not send/save; mobile and desktop; no previews in homework or tests.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
