const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=process.cwd(), built=process.env.QA_BUILT!=='0', base=built?path.join(root,'_site'):root;
const variants=[['a','14','Collecting','graduation.webp','wedding.webp'],['b','15','Headphones','graduation-selfie.webp','first-school-day.webp']];
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml','.ico':'image/x-icon'};
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{channel:'msedge'})});try{
 for(const [letter,n,theme,img1,img2] of variants)for(const width of [390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1});
  const external=[]; await ctx.route('**/*',r=>{let u=new URL(r.request().url());if(u.hostname!=='angle.test'){external.push(u.origin);return r.abort()};let f=path.join(base,decodeURIComponent(u.pathname));if(u.pathname.endsWith('/'))f=path.join(f,'index.html');if(!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404});return r.fulfill({body:fs.readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'})});
  await ctx.addInitScript(()=>{const active=new WeakSet();Object.defineProperty(HTMLMediaElement.prototype,'paused',{get(){return !active.has(this)},configurable:true});HTMLMediaElement.prototype.play=function(){active.add(this);this.dispatchEvent(new Event('play'));return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){active.delete(this);};});
  const p=await ctx.newPage();const errors=[];p.on('pageerror',err=>errors.push(err.message));
  await p.clock.install();await p.goto('https://angle.test/ege-2027/'+encodeURIComponent('Пробники')+'/egkr-dec-2026-oral-'+letter+'/');
  assert.match(await p.title(),new RegExp('^'+n+'\\.'));
  assert.equal(await p.locator('.page').count(),6);assert.equal(await p.locator('.page.active').count(),1);
  assert.equal(await p.locator('.reveal-btn-sm').count(),0);assert.equal(await p.locator('a[href^="https://darya-titova-exams.ru"]').count(),0);const name=p.locator('#oralStudentName');await name.fill('Test Learner');assert.equal(await name.inputValue(),'Test Learner');assert.equal(await p.evaluate(()=>localStorage.getItem('angle.oral.name.v1:'+location.pathname)),'Test Learner');
  const header=await p.locator('header').boundingBox();assert(header.height<=(width===390?150:110),'header height '+header.height);
  await p.locator('.page-dot').nth(1).click();assert.equal(await p.locator('#clock-p1').innerText(),'1:30');
  await p.locator('#start-p1').click();await p.clock.fastForward(1000);assert.equal(await p.locator('#clock-p1').innerText(),'1:29');
  await p.locator('.page-dot').nth(2).click();const pausedValue=await p.locator('#clock-p1').innerText();await p.clock.fastForward(3000);assert.equal(await p.locator('#clock-p1').innerText(),pausedValue,'navigation pauses timer');
  assert.equal(await p.locator('.ad-img').count(),1);assert.equal(await p.locator('.ad-img').evaluate(x=>x.complete&&x.naturalWidth>0),true);await p.locator('#seq-t40-start').click();assert.match(await p.locator('#seq-t40-label').innerText(),/1 из 4/);await p.clock.fastForward(20000);assert.match(await p.locator('#seq-t40-label').innerText(),/2 из 4/);
  await p.locator('#seq-t40-next').click();assert.match(await p.locator('#seq-t40-label').innerText(),/3 из 4/);await p.locator('#seq-t40-next').click();await p.locator('#seq-t40-next').click();assert.equal(await p.locator('#seq-t40-label').innerText(),'Готово');
  await p.locator('#seq-t40 button').last().click();assert.equal(await p.locator('#seq-t40-label').innerText(),'Готовность');
  await p.locator('.page-dot').nth(3).click();assert.match(await p.locator('.page.active h2').innerText(),new RegExp(theme));
  const audio=p.locator('#t41-audio');assert.equal(await audio.getAttribute('src'),'https://angle-suzermann.github.io/angle-media/ege-2027/egkr-dec-2026-oral-'+letter+'/audio/interview.mp3');assert.equal(await audio.evaluate(a=>a.paused),true);assert.equal(await p.locator('#seq-t41').count(),0);await p.locator('#interviewPlay').click();assert.match(await p.locator('#interviewStatus').innerText(),/Интервью идёт/);assert.equal(await audio.evaluate(a=>a.paused),false);
  await p.locator('.page-dot').nth(4).click();assert.equal(await audio.evaluate(a=>a.paused),true);assert.equal(await p.locator('.exam-photo').count(),2);assert.deepEqual(await p.locator('.exam-photo').evaluateAll(imgs=>imgs.map(x=>x.getAttribute('src').split('/').pop())),[img1,img2]);
  assert.equal(await p.locator('.exam-photo').evaluateAll(imgs=>imgs.every(x=>x.complete&&x.naturalWidth>0)),true);assert.equal(await p.locator('#clock-p4').innerText(),'2:30');assert.equal(await p.locator('#clock-s4').innerText(),'3:00');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);const body=await p.locator('.page.active').innerText();assert(!/Photo [12]|Фото [12]/.test(body));
  if(process.env.QA_SCREENSHOTS)await p.screenshot({path:path.join(require('node:os').tmpdir(),'angle-egkr-'+letter+'-'+width+'.png')});
  await p.locator('.page-dot').nth(5).click();assert.match(await p.locator('.finish-card').innerText(),/20/);assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',letter,width,'timers, questions, embedded source player, name, photos, responsive shell');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
