'use strict';
try{if(/[?&]embed=1/.test(location.search))document.documentElement.classList.add('embedded')}catch(_){}
/* ANGLE individual tracker: weekly task lists (ЕГЭ, Empower, Expert Advanced).
   Two levels of status:
     suggested  = the student says "I did it" (never counts)
     status ✓   = the teacher confirmed (the only thing that counts)
   Page config: window.TRACKER_PLANS = ['plan-id', ...]. */
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const WANT=window.TRACKER_PLANS||[];
const QP=new URLSearchParams(location.search);
const STUDENT=!!(QP.get('a')&&QP.get('p'));
const PARENT=STUDENT&&QP.get('parent')==='1'&&!WANT.every(id=>/^emp-/.test(id));
if(STUDENT&&!PARENT)document.documentElement.lang="en";
const INDIVIDUAL_CORE_PILOT=PARENT&&WANT.includes('ege-ulyana')&&QP.get('view')!=='report'&&!QP.has('report');
const individualReportCache=new Map();          // opened with a student link
/* connect another device: open a link with ?s=<code>, or paste the link/code in the settings (gear) */
const setupCode=c=>btoa(unescape(encodeURIComponent(JSON.stringify({u:c.url,t:c.token})))).replace(/\+/g,'-').replace(/\//g,'_');
function readSetup(x){try{x=String(x||'').trim();const m=x.match(/[?&]s=([^&#\s]+)/);if(m)x=m[1];x=x.replace(/-/g,'+').replace(/_/g,'/');const o=JSON.parse(decodeURIComponent(escape(atob(x))));return o.u&&o.t?{url:o.u,token:o.t}:null}catch{return null}}
(function(){const s=new URLSearchParams(location.search).get('s');if(s){const c=readSetup(s);if(c)LS.set('angleTracker.cfg',c);try{history.replaceState(null,'',location.pathname)}catch{}}})();
function addSetupUI(){if($('#cfgLink'))return;const sh=document.querySelector('#setDlg .sheet');if(!sh)return;const d=document.createElement('div');
  d.innerHTML='<hr style="border:0;border-top:1px solid #e4e0e8;margin:14px 0"><p class="sub">Connect another device (phone, Telegram, home-screen app):</p><p><button class="btn ghost" id="cfgLink">Copy setup link</button></p><label>Paste a setup link or code here</label><input type="text" id="cfgCode" placeholder="https://…?s=…" autocomplete="off"><p><button class="btn" id="cfgCodeGo">Connect with this code</button></p><p class="sub">The link contains your access token. Send it only to yourself and delete the message afterwards.</p>';
  sh.appendChild(d)}
const cfg=LS.get('angleTracker.cfg',{url:'',token:''});
const live=!STUDENT&&!!(cfg.url&&cfg.token);
let D={plans:[]};
const defaultUI={plan:null,tab:null,review:false};
let ui=STUDENT?defaultUI:LS.get('angleTracker.iui2',defaultUI);
let studentTabChosen=false;
if(STUDENT)ui={plan:null,tab:'sum',review:false};
const today=()=>new Date().toISOString().slice(0,10);
const setSync=(s,t)=>{const el=$('#sync');el.className='sync '+s;$('#syncTxt').textContent=t};
const toast=m=>{const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2600)};
const KINDS={before:'Before the lesson',classwork:'Classwork',homework:'Homework'};
const blockLabel=s=>STUDENT?String(s).replace(/^Блок(\s+\d+)$/i,'Block$1').replace(/^Неделя(\s+\d+)$/i,'Week$1'):s;
/* lessons per week: how many dates a week header can carry. TRACKER_DATES is a number, or {planId: number} */
const ndates=()=>{const t=window.TRACKER_DATES;const v=t&&typeof t==='object'?t[ui.plan]:t;return Math.max(1,+v||1)};
function cleanTaskTitle(value){return String(value??'').replace(/^\s*\d{1,3}[.)]\s+(?=\S)/,'').trim()}
const kindOpts=(sel)=>Object.keys(KINDS).map(k=>`<option value="${k}"${k===sel?' selected':''}>${KINDS[k]}</option>`).join('');
// Join overlapping lesson-date sets within this block without rewriting saved tasks.
function groupDate(t){
  const own=P()?.blocks.find(b=>b.tasks.includes(t));
  const parts=value=>dateParts(value).map(d=>trackerDateISO(d)||d);
  const dates=new Set(parts(t.date));if(!dates.size)return '';
  let changed=true;
  while(changed){changed=false;for(const other of own?.tasks||[]){const ds=parts(other.date);if(ds.some(d=>dates.has(d)))for(const d of ds)if(!dates.has(d)){dates.add(d);changed=true}}}
  return [...dates].sort().join(' · ');
}
const gKey=t=>{const date=groupDate(t);return (autoWeek(date)||t.week||'')+'|'+date};
const dateParts=d=>String(d||'').split(/\s*[·;]\s*/).map(x=>x.trim()).filter(Boolean);
function trackerDateLabel(raw){const s=String(raw||'').trim(),m=s.match(/^\d{4}-(\d{2})-(\d{2})$/),months=['January','February','March','April','May','June','July','August','September','October','November','December'];return m&&months[+m[1]-1]?months[+m[1]-1]+', '+Number(m[2]):s}
const trackerDatesLabel=raw=>dateParts(raw).map(trackerDateLabel).join(' · ');
function trackerDateISO(raw){
  const s=String(raw||'').trim();if(!s)return '';
  let y,m,d,hit=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(hit)[,y,m,d]=hit;
  else if((hit=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)))[,d,m,y]=hit;
  else{
    const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    if((hit=s.match(/^([a-z]+)[,\s]+(\d{1,2})(?:[,\s]+(\d{4}))?$/i))){m=months.indexOf(hit[1].slice(0,3).toLowerCase())+1;d=hit[2];y=hit[3]||new Date().getFullYear()}
    else if((hit=s.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/i))){m=months.indexOf(hit[2].slice(0,3).toLowerCase())+1;d=hit[1];y=hit[3]||new Date().getFullYear()}
    else return '';
  }
  const check=new Date(Date.UTC(+y,+m-1,+d));
  return check.getUTCFullYear()===+y&&check.getUTCMonth()===+m-1&&check.getUTCDate()===+d?`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`:'';
}
function autoWeek(raw){
  const plan=P(),first=plan?.blocks.find(b=>/^Block\s*1$/i.test(b.name))||plan?.blocks[0];
  const dates=(first?.tasks||[]).flatMap(t=>dateParts(t.date)).map(trackerDateISO).filter(Boolean).sort();
  const origin=dates[0]||dateParts(raw).map(trackerDateISO).filter(Boolean).sort()[0];if(!origin)return '';
  const anchor=new Date(origin+'T00:00:00Z');anchor.setUTCDate(anchor.getUTCDate()-((anchor.getUTCDay()+6)%7));
  const weeks=[...new Set(dateParts(raw).map(trackerDateISO).filter(Boolean).sort().map(iso=>{
    const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
    return Math.max(1,1+Math.round((d-anchor)/604800000));
  }))];return weeks.length?'Week '+weeks.join(' / '):'';
}
const dateInputs=(vals,cls)=>Array.from({length:Math.max(ndates(),vals.length)},(_,i)=>`<span class="tracker-date-field"><input type="date" class="${cls}" data-date-picker data-date-original="${esc(vals[i]||'')}" value="${esc(trackerDateISO(vals[i]))}" aria-label="Дата ${i+1}${i?' (необязательно)':''}"><button type="button" class="btn ghost" data-calendar-open aria-label="Открыть календарь">📅</button><button type="button" class="btn ghost tracker-date-remove" data-date-clear aria-label="Удалить дату ${i+1}" title="Удалить дату">×</button></span>`).join('');
const readDates=(root,cls)=>[...root.querySelectorAll('.'+cls)].map(i=>i.dataset.dateTouched==='1'?i.value.trim():(i.dataset.dateOriginal||i.value.trim())).filter(Boolean).join(' · ');


/* ---------- stores ---------- */
const Demo={
  async load(){
    const mk=(b,n)=>({name:'Block '+b,tasks:Array.from({length:n},(_,i)=>({n:i+1,week:'Week '+(Math.floor(i/3)+1),date:'Oct, '+(1+Math.floor(i/3)*7),when:'',unit:'',task:'Demo task '+(i+1),mode:'',link:'',points:5,status:i<n/3?'✓':'',note:'',kind:['homework','classwork','before'][i%3],suggested:i===n-2?today():''}))});
    const plans=WANT.map((id,i)=>({id,student:'Demo student '+(i+1),title:'Demo plan ('+id+')',key:'',blocks:[mk(1,9),mk(2,6)]}));
    const saved=LS.get('angleTracker.idemo2',null);
    if(saved)for(const p of plans){const s=saved[p.id];if(s)p.blocks=s}
    return {plans,reports:LS.get('angleTracker.ireports',[])};
  },
  async write(){LS.set('angleTracker.idemo2',Object.fromEntries(D.plans.map(p=>[p.id,p.blocks])))}
};
/* data requests: 90 s total limit including JSON body, then an explicit retry button */
async function fetchT(url,opts,ms){ms=ms||90000;let err;
  for(let i=0;i<1;i++){const ac=new AbortController(),t=setTimeout(()=>ac.abort(),ms);
    try{const r=await fetch(url,{...(opts||{}),signal:ac.signal});const data=await r.json();clearTimeout(t);return {ok:r.ok,status:r.status,json:async()=>data}}
    catch(e){clearTimeout(t);err=e.name==='AbortError'?new Error('The server did not answer in time.'):new Error('No connection to the server.')}}
  throw err}
const retryBtn='<p style="margin-top:12px"><button class="btn" onclick="location.reload()">Try again</button></p>';
const post=async body=>{const r=await fetchT(cfg.url||QP.get('a'),{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw new Error('Сервер временно недоступен (HTTP '+r.status+').');if(!j.ok)throw new Error(j.error||'save failed')};
const Sheets={
  async load(){const r=await fetchT(cfg.url+'?token='+encodeURIComponent(cfg.token)+'&view=plans');const j=await r.json();if(!j.ok)throw new Error(j.error||'load failed');return j.data},
  async write(op){await post({...op,token:cfg.token})}
};
const StudentStore={
  async load(){const r=await fetchT(individualRecipientUrl(PARENT?'parent':'student',INDIVIDUAL_CORE_PILOT?'core':''));const j=await r.json();if(!j.ok)throw new Error('This link is not valid. Ask your teacher for a new one.');return j.data},
  async write(op){await post({...op,key:QP.get('p')})}
};
const Store=STUDENT?StudentStore:(live?Sheets:Demo);
const QK=STUDENT?'angleTracker.iqueueS':'angleTracker.iqueue';
let queueDb;
let pending=[];
let unstored=[];
let flushing=false;
let retryTimer;
let saveError='';
let queueReady=false;
let persisting;
let queueRevision=0;
let requestedResolution;

function openQueue(){
  if(!queueDb)queueDb=new Promise((resolve,reject)=>{
    const request=indexedDB.open('angleTracker.individualWrites',1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('writes',{autoIncrement:true}).createIndex('queue','queue');
      db.createObjectStore('migrations');
    };
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();queueDb=null};
      resolve(db);
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('Хранилище правок занято другой вкладкой.'));
  }).catch(error=>{queueDb=null;throw error});
  return queueDb;
}

async function queueTransaction(names,mode,run){
  const db=await openQueue();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(names,mode);
    let result;
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error||new Error('Локальная запись прервана.'));
    run(tx,value=>{result=value});
  });
}

async function migrateQueue(){
  let legacy=null;
  try{legacy=localStorage.getItem(QK)}catch{}
  if(!legacy)return;
  const ops=JSON.parse(legacy);
  if(!Array.isArray(ops))throw new Error('Старую очередь правок не удалось прочитать.');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(legacy));
  const fingerprint=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  await queueTransaction(['writes','migrations'],'readwrite',tx=>{
    const migrations=tx.objectStore('migrations');
    const previous=migrations.get(QK);
    previous.onsuccess=()=>{
      if(previous.result===fingerprint)return;
      const writes=tx.objectStore('writes');
      for(const op of ops)writes.add({queue:QK,op});
      migrations.put(fingerprint,QK);
    };
  });
  // Remove only the legacy copy that was committed to IndexedDB.
  try{if(localStorage.getItem(QK)===legacy)localStorage.removeItem(QK)}catch{}
}

function readQueue(){
  return queueTransaction(['writes'],'readonly',(tx,done)=>{
    const entries=[];
    const request=tx.objectStore('writes').index('queue').openCursor(QK);
    request.onsuccess=()=>{
      const cursor=request.result;
      if(!cursor){done(entries);return}
      entries.push({id:cursor.primaryKey,op:cursor.value.op,conflict:cursor.value.conflict});
      cursor.continue();
    };
  });
}

async function send(op){
  if(!live&&!STUDENT){await Demo.write();return}
  // The form can mutate its task again before the transaction completes.
  unstored.push(JSON.parse(JSON.stringify(op)));
  queueRevision++;
  setSync('busy','Saving…');
  persistQueue().catch(()=>{});
  if(queueReady)flush();
}

function hasQueuedWrites(){return pending.length||unstored.length||flushing}
window.addEventListener('beforeunload',event=>{
  if(!unstored.length)return;
  event.preventDefault();
  event.returnValue='';
});
window.addEventListener('online',()=>{if(queueReady)flush()});
function isWriteConflict(error){
  const message=(error.message||String(error)).replace(/^(?:(?:Error|Exception):\s*)+/,'');
  return /^(?:Row not found(?: in Tasks)?$|Duplicate task ID$|Task IDs are immutable$|Invalid task (?:rank|ID)$|Date move request ID already used$|Место задания уже занято\.|Задания изменились\.|Дата уже изменена в другой вкладке\.|Не удалось однозначно найти задание)/.test(message);
}

function writeScope(op){
  if(op.a==='addPlan')return {plan:op.id};
  if(!['addTask','setTask','deleteTask','suggest','moveTaskDates'].includes(op.a))return {};
  const scope={plan:op.plan,block:op.block};
  const targets=op.a==='moveTaskDates'?op.targets:[op.a==='addTask'?op.task:op];
  if(!targets?.length||targets.some(target=>!target?.uid))return scope;
  scope.ids=new Set(targets.map(target=>target.uid));
  if(op.a==='addTask'||op.a==='deleteTask')scope.ranks=new Set([Number(targets[0].n)]);
  if(op.a==='setTask'&&op.field==='n')scope.ranks=new Set([Number(op.n),Number(op.value)]);
  return scope;
}

function writesOverlap(a,b){
  if(!a.plan||!b.plan)return true;
  if(a.plan!==b.plan)return false;
  if(!a.block||!b.block)return true;
  if(a.block!==b.block)return false;
  if(!a.ids||!b.ids)return true;
  return [...a.ids].some(id=>b.ids.has(id))||
    !!(a.ranks&&b.ranks&&[...a.ranks].some(rank=>b.ranks.has(rank)));
}

function parkedWrites(entries){
  const barriers=[];
  return entries.filter(entry=>{
    const scope=writeScope(entry.op);
    if(!entry.conflict&&!barriers.some(other=>writesOverlap(scope,other)))return false;
    barriers.push(scope);
    return true;
  });
}

function describeWrite(op){
  if(op.a==='addPlan')return op.title||op.id;
  const block=D.plans.find(plan=>plan.id===op.plan)?.blocks.find(item=>item.name===op.block);
  const title=op.identity?.task||op.task?.task||block?.tasks.find(task=>op.uid?task.uid===op.uid:Number(task.n)===Number(op.n))?.task;
  const action={addTask:'создание',deleteTask:'удаление',suggest:'отметка',moveTaskDates:'перенос дат'}[op.a]||op.field||op.a;
  return [op.plan,op.block,title||(op.targets?op.targets.map(target=>target.task).join(', '):op.n),action].filter(Boolean).join(' · ');
}

function conflictRows(op,data){
  return data.plans.find(plan=>plan.id===(op.plan||op.id))?.blocks.find(block=>block.name===op.block)?.tasks||[];
}

function findConflictTask(rows,target){
  const identity=target.identity||target;
  const matches=rows.filter(row=>target.uid?row.uid===target.uid:
    typeof identity.task==='string'&&typeof identity.link==='string'&&row.task===identity.task&&row.link===identity.link);
  return matches.length===1?matches[0]:null;
}

function requestUuid(){
  if(crypto.randomUUID)return crypto.randomUUID();
  const hex=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
  return hex.slice(0,8)+'-'+hex.slice(8,12)+'-4'+hex.slice(13,16)+'-8'+hex.slice(17,20)+'-'+hex.slice(20);
}

function reviewConflict(op,data){
  const rows=conflictRows(op,data);
  const items=op.a==='moveTaskDates'?op.targets:[op.a==='addTask'?op.task:op];
  const matches=items.map(target=>({target,row:findConflictTask(rows,target)}));
  const field=op.a==='moveTaskDates'?'date':op.a==='suggest'?'suggested':op.field;
  const display=matches.map(({target,row})=>{
    const title=row?.task||target.identity?.task||target.task||('Задание '+target.n);
    let server=row?(field?(row[field]||'—'):'Задание существует'):'Задание не найдено';
    if(op.a==='addTask'||op.field==='n'){
      const rank=Number(op.a==='addTask'?target.n:op.value);
      const occupant=rows.find(item=>item!==row&&Number(item.n)===rank);
      if(occupant)server+=' · позиция '+rank+' занята заданием «'+occupant.task+'»';
    }
    const mine=op.a==='deleteTask'?'Удалить задание':op.a==='addTask'?'Создать на позиции '+target.n:
      op.a==='moveTaskDates'?op.date||'Убрать дату':op.a==='suggest'?(op.value?'Отметить сдачу':'Снять отметку'):String(op.value??'—');
    return {title,server:String(server),mine:String(mine)};
  });
  const missing=matches.filter(({target,row})=>target.uid&&!row&&!rows.some(task=>task.uid===target.uid)&&op.a!=='addTask').map(({target})=>target.uid);
  const row=matches[0]?.row;
  let next;
  if(op.a==='moveTaskDates'&&matches.every(item=>item.row)){
    const targets=matches.map(({row:task})=>({n:Number(task.n),uid:task.uid||'',task:task.task||'',link:task.link||'',date:task.date||''}));
    const changed=targets.some((target,i)=>['n','uid','task','link','date'].some(key=>String(target[key]??'')!==String(op.targets[i][key]??'')));
    next={...op,targets,requestId:changed?requestUuid():op.requestId};
  }else if(op.a==='addTask'){
    if(row||!rows.some(task=>Number(task.n)===Number(op.task.n)))next=op;
  }else if(row&&['setTask','deleteTask','suggest'].includes(op.a)){
    if(op.field!=='n'||!rows.some(task=>task!==row&&Number(task.n)===Number(op.value))){
      next={...op,n:row.n,uid:row.uid||'',identity:{task:row.task,link:row.link}};
    }
  }
  return {display,next,missing,rows,signature:JSON.stringify(display)};
}

function hasEarlierConflict(entry,entries){
  const scope=writeScope(entry.op);
  return parkedWrites(entries.filter(other=>other.id<entry.id))
    .some(other=>writesOverlap(scope,writeScope(other.op)));
}

function conflictDependents(entry,entries){
  const barriers=[writeScope(entry.op)];
  return entries.filter(other=>{
    if(other.id<=entry.id)return false;
    const scope=writeScope(other.op);
    if(!barriers.some(otherScope=>writesOverlap(scope,otherScope)))return false;
    barriers.push(scope);
    return true;
  });
}

// When a date edit is abandoned, rebase only the exact optimistic date carried by a later batch.
function rebaseAfterServerChoice(entry,entries,review,removed){
  const op=entry.op;
  const oldDate=op.a==='moveTaskDates'?op.date:op.a==='setTask'&&op.field==='date'?op.value:undefined;
  if(oldDate===undefined)return [];
  const selected=new Set(op.a==='moveTaskDates'?op.targets.map(target=>target.uid):[op.uid]);
  const basis=new Map(review.rows.filter(row=>row.uid&&selected.has(row.uid)).map(row=>[row.uid,row.date||'']));
  const changes=[];
  for(const other of entries){
    if(other.id<=entry.id||removed.has(other.id)||other.op.plan!==op.plan||other.op.block!==op.block)continue;
    if(other.op.a==='moveTaskDates'){
      const targets=other.op.targets.map(target=>{
        if(!basis.has(target.uid))return target;
        const date=basis.get(target.uid);
        basis.delete(target.uid);
        return target.date===oldDate&&target.date!==date?{...target,date}:target;
      });
      if(targets.some((target,i)=>target!==other.op.targets[i])){
        changes.push({...other,op:{...other.op,targets,requestId:requestUuid()}});
      }
    }else if(other.op.a==='deleteTask'||other.op.field==='date'||!writeScope(other.op).ids){
      if(other.op.uid)basis.delete(other.op.uid);
      else basis.clear();
    }
  }
  return changes;
}

async function applyConflictChoice(choice){
  const entry=pending.find(item=>item.id===choice.id&&item.conflict);
  if(!entry||JSON.stringify(entry.op)!==choice.original){toast('Очередь уже изменилась. Откройте конфликт заново.');return false}
  if(hasEarlierConflict(entry,pending)){toast('Сначала разрешите предыдущий связанный конфликт.');return false}
  const review=reviewConflict(entry.op,await Store.load());
  if(review.signature!==choice.signature){toast('Данные на сервере изменились. Откройте конфликт заново.');return false}
  if(choice.useMine&&!review.next){toast('Эту правку нельзя безопасно применить.');return false}
  const removed=new Set([entry.id]);
  if(!choice.useMine&&choice.removeIds?.length){
    const requested=new Set(choice.removeIds);
    const missing=new Set(review.missing);
    const dependents=conflictDependents(entry,pending);
    for(const other of dependents){
      if(requested.has(other.id)&&other.op.plan===entry.op.plan&&other.op.block===entry.op.block&&missing.has(other.op.uid)&&
          ['setTask','deleteTask','suggest'].includes(other.op.a))removed.add(other.id);
    }
  }
  const rebased=choice.useMine?[]:rebaseAfterServerChoice(entry,pending,review,removed);
  await queueTransaction(['writes'],'readwrite',tx=>{
    const writes=tx.objectStore('writes');
    if(choice.useMine)writes.put({queue:QK,op:review.next},entry.id);
    else for(const id of removed)writes.delete(id);
    for(const {id,op,conflict} of rebased)writes.put({queue:QK,op,conflict},id);
  });
  return true;
}

async function openConflictDialog(){
  const dialog=document.createElement('dialog');
  dialog.className='sheet';
  dialog.setAttribute('aria-label','Разрешить конфликт');
  dialog.style.width='min(44rem, calc(100vw - 24px))';
  dialog.style.whiteSpace='pre-wrap';
  const heading=document.createElement('h2');heading.textContent='Разрешить конфликт';
  const picker=document.createElement('select');picker.setAttribute('aria-label','Конфликтующая правка');
  const body=document.createElement('div');body.setAttribute('aria-live','polite');
  const note=document.createElement('p');
  const removeMissing=document.createElement('input');removeMissing.type='checkbox';
  const removeLabel=document.createElement('label');
  removeLabel.append(removeMissing,' Снять перечисленные правки для удалённых заданий');
  const buttons=document.createElement('p');
  const action=(title,fn)=>{
    const button=document.createElement('button');button.type='button';button.className='btn ghost';button.textContent=title;
    button.addEventListener('click',fn);
    buttons.append(button,' ');
    return button;
  };
  let entries=[],current,revision=0;
  const choose=useMine=>{
    if(!current)return;
    const {removable,...selection}=current;
    requestedResolution={...selection,useMine,removeIds:!useMine&&removeMissing.checked?removable:[]};
    queueRevision++;
    dialog.close();
    flush();
  };
  const mine=action('Применить мою версию',()=>choose(true));
  const server=action('Оставить версию с сервера',()=>choose(false));
  action('Закрыть',()=>dialog.close());
  function loading(message){
    current=null;mine.disabled=true;server.disabled=true;removeLabel.hidden=true;removeMissing.checked=false;
    body.textContent=message;note.textContent='';
  }
  async function show(){
    const attempt=++revision;
    const entry=entries.find(item=>String(item.id)===picker.value);
    loading('Читаю актуальные данные сервера…');
    if(hasEarlierConflict(entry,entries)){loading('Сначала разрешите предыдущий связанный конфликт.');return}
    try{
      const data=await Store.load();
      if(attempt!==revision||!dialog.open)return;
      const review=reviewConflict(entry.op,data);
      const related=conflictDependents(entry,entries);
      body.textContent=review.display.map(item=>item.title+'\nМоя версия: '+item.mine+'\nНа сервере: '+item.server).join('\n\n');
      note.textContent=entry.conflict+(entry.op.a==='moveTaskDates'?'\nРешение касается всего пакета дат.':'')+
        (related.length?'\nСвязанные правки ('+related.length+') будут проверены по порядку.':'');
      const removable=related.filter(item=>item.op.plan===entry.op.plan&&item.op.block===entry.op.block&&
        review.missing.includes(item.op.uid)&&['setTask','deleteTask','suggest'].includes(item.op.a));
      if(removable.length){
        removeLabel.hidden=false;
        note.textContent+='\nПравки для отсутствующих заданий: '+removable.map(item=>describeWrite(item.op)).join('; ');
      }
      if(!review.next)note.textContent+='\nМою версию сейчас нельзя применить безопасно.';
      current={id:entry.id,original:JSON.stringify(entry.op),signature:review.signature,removable:removable.map(item=>item.id)};
      mine.disabled=!review.next;server.disabled=false;
    }catch(error){if(attempt===revision)loading(error.message||String(error))}
  }
  picker.addEventListener('change',show);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.append(heading,picker,body,note,removeLabel,buttons);
  loading('Загружаю очередь…');
  document.body.append(dialog);dialog.showModal();
  try{
    entries=await readQueue();
    for(const entry of entries.filter(item=>item.conflict)){
      const option=document.createElement('option');
      option.value=String(entry.id);option.textContent=describeWrite(entry.op);picker.append(option);
    }
    if(!picker.options.length){loading('Подтверждённых конфликтов больше нет.');return}
    await show();
  }catch(error){loading(error.message||String(error))}
}

document.addEventListener('click',e=>{
  if(!e.target.closest('#sync')||(!saveError&&!hasQueuedWrites()))return;
  if(pending.some(entry=>entry.conflict)){openConflictDialog();return}
  const waiting=[...pending.map(entry=>entry.op),...unstored];
  alert('Ожидают сохранения: '+waiting.length+' изменений.\n\n'+(saveError||'Отправка ещё выполняется.')+
    '\n\n'+waiting.map(describeWrite).join('\n')+
    (unstored.length?'\n\nЧасть правок пока только в этой вкладке. Оставьте её открытой.':'\n\nНе очищайте данные браузера.'));
});
// Narrow repair for the verified Safari queue from 3 November; never infer arbitrary rows.
async function writeQueuedTask(op){
  if(op.a==='setTask'&&op.uid)return Store.write(op);
  if(!STUDENT&&op.a==='setTask'&&op.field==='n')return writeQueuedOrder(op);
  const legacyStatus=op.a==='setTask'&&op.plan==='ege-ulyana'&&op.block==='Block 3'&&Number(op.n)===17.75&&op.field==='status'&&['','In progress'].includes(op.value);
  if(!STUDENT&&op.a==='setTask'&&(op.identity||legacyStatus))return writeQueuedField(op,legacyStatus);
  try{return await Store.write(op)}catch(error){
    const names={18:'Holidays and Traditions — Lexis input — Classwork',19:'Holidays and Traditions — Lexis input — Homework'};
    if(STUDENT||!String(error.message).includes('Row not found in Tasks')||op.a!=='setTask'||op.plan!=='ege-ulyana'||op.block!=='Block 3'||op.field!=='date'||op.value!=='2026-11-04 · 2026-11-05 · 2026-11-06'||!names[op.n])throw error;
    const data=await Store.load(),tasks=data.plans.find(p=>p.id===op.plan)?.blocks.find(b=>b.name===op.block)?.tasks||[];
    const matches=tasks.filter(t=>t.n===Number(op.n)+0.5&&t.task===names[op.n]);
    if(tasks.some(t=>t.n===Number(op.n))||matches.length!==1)throw error;
    return await Store.write({...op,n:matches[0].n});
  }
}
// Status/date/text edits must follow the task when another device changes its order.
async function writeQueuedField(op,legacyStatus){
  const identity=op.identity||(legacyStatus?{task:'National Unity Day — Classwork',link:'https://angle-suzermann.github.io/ege-2027/3.%20%D0%A0%D0%BE%D1%81%D1%81%D0%B8%D1%8F/01.%20%D0%9B%D0%B5%D0%BA%D1%81%D0%B8%D0%BA%D0%B0/russia-unity-day-lesson/'}:null);
  const data=await Store.load(),tasks=data.plans.find(p=>p.id===op.plan)?.blocks.find(b=>b.name===op.block)?.tasks||[];
  const matches=tasks.filter(t=>t.task===identity.task&&t.link===identity.link);
  if(!matches.length&&['task','link'].includes(op.field)){
    const completed={...identity,[op.field]:op.value};
    const done=tasks.filter(t=>t.task===completed.task&&t.link===completed.link);
    if(done.length===1&&Number(done[0].n)===Number(op.n))return;
  }
  if(matches.length!==1)throw Error('Не удалось однозначно найти задание. Изменение сохранено в очереди.');
  const target=matches[0];
  // Also make retries of a completed text/link edit safe after a lost reply.
  if(String(target[op.field]??'')===String(op.value??''))return;
  return Store.write({...op,n:target.n});
}
// Order is mutable: verify the task identity against fresh rows before writing a rank.
async function writeQueuedOrder(op){
  const legacy=op.plan==='ege-ulyana'&&op.block==='Block 3'&&Number(op.n)===17.5&&Number(op.value)===20.5;
  const identity=op.identity||(legacy?{task:'National Unity Day — Classwork'}:null);
  if(!identity)return Store.write(op);
  const data=await Store.load(),tasks=data.plans.find(p=>p.id===op.plan)?.blocks.find(b=>b.name===op.block)?.tasks||[];
  const matches=tasks.filter(t=>t.task===identity.task&&(identity.link===undefined||t.link===identity.link));
  if(matches.length!==1)throw Error('Не удалось однозначно найти задание для перестановки. Изменение сохранено в очереди.');
  const target=matches[0];
  if(tasks.some(t=>t!==target&&Number(t.n)===Number(op.value)))throw Error('Место задания уже занято. Изменение сохранено в очереди.');
  if(Number(target.n)===Number(op.value))return; // previous request succeeded; its reply was lost
  return Store.write({...op,n:target.n});
}
function persistQueue(){
  if(!persisting)persisting=(async()=>{
    await migrateQueue();
    while(unstored.length){
      const batch=unstored.slice();
      await queueTransaction(['writes'],'readwrite',tx=>{
        const writes=tx.objectStore('writes');
        for(const op of batch)writes.add({queue:QK,op});
      });
      unstored.splice(0,batch.length);
    }
  })().finally(()=>{persisting=null});
  return persisting;
}

async function drainQueue(){
  let processed=false;
  let resolved=false;
  let revision;
  do{
    revision=queueRevision;
    await persistQueue();
    pending=await readQueue();
    if(requestedResolution){
      const choice=requestedResolution;
      requestedResolution=null;
      if(await applyConflictChoice(choice)){
        resolved=true;
        pending=await readQueue();
      }
    }
    const barriers=[];
    for(const entry of pending.slice()){
      const {id,op}=entry,scope=writeScope(op);
      // Week labels are derived from dates and carry no dependency.
      const obsolete=op.a==='setTask'&&op.field==='week';
      if(!obsolete&&(entry.conflict||barriers.some(other=>writesOverlap(scope,other)))){
        barriers.push(scope);
        continue;
      }
      setSync('busy','Saving…');
      try{
        if(!obsolete)await writeQueuedTask(op);
      }catch(error){
        if(!isWriteConflict(error))throw error;
        const conflict=error.message||String(error);
        await queueTransaction(['writes'],'readwrite',tx=>tx.objectStore('writes').put({queue:QK,op,conflict},id));
        entry.conflict=conflict;
        barriers.push(scope);
        continue;
      }
      await queueTransaction(['writes'],'readwrite',tx=>tx.objectStore('writes').delete(id));
      pending=pending.filter(entry=>entry.id!==id);
      processed=true;
    }
  }while(revision!==queueRevision||unstored.length);
  return {processed,resolved,revision};
}

async function refreshAfterConflict(revision){
  try{
    const data=await Store.load();
    if(queueRevision!==revision||unstored.length)return;
    D.plans=newestFirst((data.plans||[]).filter(plan=>STUDENT||!WANT.length||WANT.includes(plan.id)));
    render();
  }catch(error){toast('Решение сохранено. Обновите страницу для сверки с сервером.')}
}

async function flush(){
  if(flushing)return;
  clearTimeout(retryTimer);
  flushing=true;
  let completed;
  try{
    completed=navigator.locks?await navigator.locks.request(QK,drainQueue):await drainQueue();
    const conflicts=pending.filter(entry=>entry.conflict).length;
    if(conflicts){
      const waiting=pending.length-conflicts;
      setSync('err','Конфликты: '+conflicts+(waiting?' · ждут: '+waiting:'')+' ⓘ');
      $('#sync').title='Нажмите, чтобы посмотреть конфликтующие и ожидающие правки.';
      $('#sync').style.cursor='pointer';
    }else{
      if(completed.processed||completed.resolved||saveError)setSync('ok','Saved');
      $('#sync').removeAttribute('title');
      $('#sync').style.cursor='';
    }
    saveError='';
    if(completed.processed)scheduleIndividualRewards();
    if(completed.resolved)refreshAfterConflict(completed.revision);
  }catch(error){
    saveError=(unstored.length?'Не удалось сохранить правки на этом устройстве. ':'')+(error.message||String(error));
    setSync('err','Не сохранено ('+(pending.length+unstored.length)+') ⓘ');
    $('#sync').title=saveError;
    $('#sync').style.cursor='pointer';
    toast(saveError);
    retryTimer=setTimeout(flush,8000);
  }finally{
    flushing=false;
    if(completed&&(completed.revision!==queueRevision||unstored.length))flush();
  }
}

/* ---------- scoring: only teacher-confirmed ✓ counts ---------- */
const ratio=(e,p)=>p>0?e/p:null;
function score(tasks){let e=0,p=0;for(const t of tasks){if(t.status==='N/A')continue;p+=+t.points||0;if(t.status==='✓')e+=+t.points||0}
  return{e,p,r:ratio(e,p),done:tasks.filter(t=>t.status==='✓').length,n:tasks.filter(t=>t.status!=='N/A').length,wait:tasks.filter(t=>t.suggested&&t.status!=='✓').length}}
const planScore=pl=>score(pl.blocks.flatMap(b=>b.tasks));
const fmt=r=>r==null?'–':Math.round(r*100)+'%';
const pcClass=r=>r==null?'pc-none':r>=.8?'pc-hi':r>=.5?'pc-mid':'pc-lo';
function ring(r,size=88){const R=size/2-8,C=2*Math.PI*R,v=r==null?0:r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${R}" fill="none" stroke="#e8e3ee" stroke-width="9"/><circle cx="${size/2}" cy="${size/2}" r="${R}" fill="none" stroke="${v>=.8?'#4f9d52':v>=.5?'#d9a900':'#c7586a'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-v)}" transform="rotate(-90 ${size/2} ${size/2})"/></svg><b>${fmt(r)}</b></div>`}
/* students keep their order; one student's plans go newest first (the Sheet lists them oldest first) */
function newestFirst(plans){
  const names=[];plans.forEach(p=>{if(!names.includes(p.student))names.push(p.student)});
  return names.flatMap(n=>plans.filter(p=>p.student===n).reverse());
}
const P=()=>D.plans.find(p=>p.id===ui.plan);
const safeLink=u=>/^https?:\/\//i.test(u||'')?u:'';
const stateOf=t=>t.status==='✓'?'ok':t.status==='N/A'?'na':t.suggested?'sug':t.status==='In progress'?'partial':'';
const fmtDay=d=>{try{return new Date(d+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})}catch{return d}};

/* ---------- views ---------- */
function taskResultPercent(t){
  const note=String(t.note||'');
  // Recognize both imports and automatic submissions, including after teacher comments.
  const m=note.match(/\b(?:Worksheet|MEE)\s+(\d{1,3})%/i)||note.match(/Автозапись\s+\d{4}-\d{2}-\d{2}:\s*сдано,\s*(\d{1,3})%/i);
  return m&&Number(m[1])<=100?Number(m[1]):null;
}
function stBtn(bi,t){
  const s=stateOf(t),icon={ok:'✓',na:'–',sug:'?',partial:'◐','':''}[s];
  const label=(STUDENT?{ok:'Confirmed by teacher',na:'Not assigned',sug:'Waiting for review',partial:'Started — continue next lesson',"":'Not done yet'}:{ok:'Confirmed by teacher',na:'Not assigned',sug:'You said you did it. Waiting for your teacher',partial:'Начато — продолжить на следующем уроке',"":'Not done yet'})[s];
  const dis=STUDENT&&(s==='ok'||s==='na');
  const pc=taskResultPercent(t);
  const ringAttr=pc==null||s==='partial'?'':` style="--p:${pc};--rc:${pc>=80?'#4f9d52':pc>=50?'#d9a900':'#c7586a'}"`;
  const lab2=pc==null?label:label+' · '+pc+'%';
  return `<button class="st ${s}${pc==null||s==='partial'?'':' pr'}"${ringAttr} data-tk="${bi}|${t.n}" aria-label="${lab2}" title="${lab2}"${dis?' disabled':''}>${icon}</button>`;
}
function taskCard(pl,bi,t,number){
  const k=KINDS[t.kind]?t.kind:'homework';
  // Students can open assigned tasks; teachers retain access to every task.
  const l=STUDENT&&t.status==='N/A'?'':safeLink(t.link);
  const name=cleanTaskTitle(t.task);
  const title=l?`<a href="${esc(l)}" target="_blank" rel="noopener">${esc(name)}</a>`:esc(name);
  const sub=[t.mode,t.unit,t.due?(STUDENT?'Due ':'Сдать до ')+fmtDay(t.due):'',t.points+(STUDENT?' points':' pts')].filter(Boolean).map(esc).join(' · ');
  const s=stateOf(t);
  const tag=s==='partial'?`<span class="tag partial">${STUDENT?'Started — continue':'Начато — продолжить'}</span>`:s==='sug'?`<span class="tag sug">${STUDENT?'Waiting for review':'Suggested'}${t.suggested&&t.suggested.length===10?' · '+esc(fmtDay(t.suggested)):''}</span>`:s==='ok'?`<span class="tag ok">Confirmed</span>`:'';
  let note='';
  if(STUDENT)note=t.note?`<div class="tnote">${esc(t.note)}</div>`:'';
  else if(t.note)note=`<div class="tnote">${esc(t.note)}</div>`;
  const tools=STUDENT?'':`<span class="tools-sm">${s==='sug'?`<button class="lnk" data-ret="${bi}|${t.n}">Return</button>`:''}<button class="lnk" data-task-date="${bi}|${t.n}">Task date</button><button class="lnk" data-en="${bi}|${t.n}" title="Edit or delete this task">✎ Edit</button></span>`;
  let ed='';
  if(!STUDENT&&ui.tedit===bi+'|'+t.n){
    ed=`<div class="tedit" data-te="${bi}|${t.n}"><div class="tegrid"><div class="c-full"><label>Task</label><input type="text" data-f="task" value="${esc(cleanTaskTitle(t.task))}"></div>
    <div class="c-full"><label>Тип задания</label><div class="tracker-kinds">${Object.keys(KINDS).map(kind=>`<label><input type="radio" name="task-kind" data-f="kind" value="${kind}"${kind===k?' checked':''}> ${KINDS[kind]}</label>`).join('')}</div></div><div><label>Points</label><input type="number" data-f="points" min="0" value="${esc(t.points)}"></div>
    <div class="c-full"><p class="sub">Current dates: ${esc(trackerDatesLabel(t.date)||'Not set')}</p><label>New date <span class="sub">(optional)</span><input type="date" data-single-task-date></label></div>
    <div class="c-full"><label>Link</label><input type="text" data-f="link" value="${esc(t.link)}" placeholder="https://"></div>
    <div><label>Срок сдачи</label><input type="date" data-f="due" value="${esc(t.due||'')}"></div><div class="c-full"><label>Mode</label><input type="text" data-f="mode" value="${esc(t.mode)}"></div>
    <div class="c-full"><label>Note for the student</label><input type="text" data-f="note" value="${esc(t.note)}"></div></div>
    <p class="erow"><button class="btn" data-tsave="1">Save</button><button class="btn ghost" data-tcancel="1">Cancel</button><button class="btn danger" data-tdel="1">Delete task</button></p></div>`;
  }
  const handle=STUDENT?'':`<button type="button" class="task-drag" data-task-drag="${bi}|${t.n}" aria-label="Изменить порядок: ${esc(name)}" title="Перетащите; с клавиатуры — стрелки вверх/вниз">⋮⋮</button>`;
  return `<div class="task k-${k} s-${s}" data-task-row="${bi}|${t.n}">${handle}<div class="tb"><div class="tt"><span class="task-number">${esc(number??t.n)}.</span> ${title}</div><div class="tm"><span class="kind k-${k}">${KINDS[k]}</span>${sub?`<span class="sub">${sub}</span>`:''}${tag}${tools}</div>${note}</div>${stBtn(bi,t)}</div>${ed}`;
}
function groupWeeks(tasks){
  const g=[],ix={};for(const t of tasks){const key=gKey(t);if(ix[key]==null){ix[key]=g.length;g.push({key,week:autoWeek(groupDate(t))||t.week||'',date:groupDate(t),items:[]})}g[ix[key]].items.push(t)}
  // Sort by lesson date, never by task insertion order (which changes after a move).
  const firstDate=group=>dateParts(group.date).map(trackerDateISO).filter(Boolean).sort()[0]||'';
  return g.sort((a,b)=>{const ad=firstDate(a),bd=firstDate(b);if(ad&&bd)return bd.localeCompare(ad);if(ad||bd)return ad?-1:1;return (Number((b.week||'').match(/\d+/)?.[0])||0)-(Number((a.week||'').match(/\d+/)?.[0])||0)});
}
function viewBlock(pl,bi,only){
  const b=pl.blocks[bi];if(!b)return '';
  const tasks=only?b.tasks.filter(t=>t.suggested&&t.status!=='✓'):b.tasks;
  if(!tasks.length)return '';
  const sc=score(b.tasks);
  const canEdit=!STUDENT&&!only;
  const dates=[...new Set(b.tasks.map(t=>t.date||''))];
  const blockTools=canEdit?`<details style="margin:8px 0 12px"><summary class="lnk">Настройки блока</summary><div class="erow" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="btn ghost" data-block-edit="${bi}">Изменить даты блока</button><button type="button" class="btn ghost" data-block-delete="${bi}">Удалить блок</button></div></details>`:'';
  const blockEdit=canEdit&&ui.blockEdit===bi?`<div class="gedit" data-block-form="${bi}"><p class="sub">Новые даты будут применены ко всем ${b.tasks.length} заданиям блока. Содержание, баллы и отметки сохранятся.</p><label>Даты всего блока</label><div class="dgrid">${dateInputs(dates.length===1?dateParts(dates[0]):[],'block-new-date')}</div><p class="erow"><button type="button" class="btn" data-block-save="${bi}">Применить ко всему блоку</button><button type="button" class="btn ghost" data-block-cancel>Отмена</button></p></div>`:'';
  const body=groupWeeks(tasks).map((g,gi)=>{const gs=score(g.items),gk=bi+'|'+encodeURIComponent(g.key);
    const chips=dateParts(g.date).map(d=>`<span class="dchip">${esc(trackerDateLabel(d))}</span>`).join('')||(g.date?`<span class="dchip">${esc(trackerDatesLabel(g.date))}</span>`:'');
    const ge=canEdit&&ui.gedit===gk?`<div class="gedit" data-ge="${gk}"><div class="xgrid"><div><label>Неделя · от начала Block 1</label><input type="text" class="gw" readonly value="${esc(g.week)}" placeholder="Week 5"></div></div><label style="margin-top:8px">Даты всех заданий этой группы</label><div class="dgrid">${dateInputs(dateParts(g.date),'gd')}</div><p class="erow"><button class="btn" data-gsave="1">Перенести все ${g.items.length} заданий</button><button class="btn ghost" data-gcancel="1">Cancel</button><button class="btn danger" data-gdel="1">Delete all ${g.items.length} tasks of this block</button></p></div>`:'';
    const gadd=canEdit?`<details style="padding:10px"><summary class="lnk">+ Задание на эту дату</summary><div class="gadd" data-gadd="${gk}"><input type="text" data-gaddt placeholder="+ add a task to this date"><input type="text" data-gaddl placeholder="link (optional)"><select data-gaddk>${kindOpts('homework')}</select><button class="btn ghost" data-gaddgo="1">Add</button></div></details>`:'';
    return `<section class="wgrp w${gi%2}"><div class="wk">${chips}${g.week?`<span class="wlab">${esc(blockLabel(g.week))}</span>`:''}<span class="wcnt">${`${gs.done} of ${gs.n} confirmed`}</span>${canEdit?`<button class="lnk gedbtn" data-gedit="${gk}">Даты всех ${g.items.length} заданий</button>`:''}</div>${ge}${g.items.map((t,i)=>taskCard(pl,bi,t,i+1)).join('')}${gadd}</section>`}).join('');
  return `<div class="card blk"><div class="unit-head"><div><h2>${esc(blockLabel(b.name))}</h2><div class="sub">${`${sc.done} of ${sc.n} confirmed`}${sc.wait?` · <b class="waitc">${sc.wait} waiting for review</b>`:''} · ${`${sc.e} of ${sc.p} points`}</div></div><span class="${pcClass(sc.r)} bigpc">${fmt(sc.r)}</span></div>${blockTools}${blockEdit}${body}</div>`;
}
function batchTasks(value){
  return value.split('\n').map(line=>{
    const [task,link='']=line.split('|');
    return {task:task.trim(),link:link.trim()};
  }).filter(row=>row.task);
}
function renderBatchKinds(input){
  const list=$('#ntTaskKinds'), previous=new Map();
  for(const select of list.querySelectorAll('select')){
    const name=select.dataset.taskName;
    if(!previous.has(name))previous.set(name,[]);
    previous.get(name).push(select.value);
  }
  list.innerHTML=batchTasks(input.value).map(({task},index)=>{
    const kind=previous.get(task)?.shift()||'';
    return `<div style="margin-top:8px;overflow-wrap:anywhere"><label for="ntKind${index}">${index+1}. ${esc(task)}</label><select id="ntKind${index}" data-task-name="${esc(task)}"><option value="">Use default kind</option>${kindOpts(kind)}</select></div>`;
  }).join('');
}
function addBar(pl,bi){
  if(STUDENT)return '';
  const b=pl.blocks[bi],open=ui.addOpen||!pl.blocks.length;
  const groups=b?groupWeeks(b.tasks):[];
  const opts=groups.map((g,i)=>`<option value="${esc(g.key)}"${i===0?' selected':''}>${esc([g.week,trackerDatesLabel(g.date)].filter(Boolean).join(' · ')||'(no date)')}</option>`).join('')+`<option value="__new"${groups.length?'':' selected'}>New date…</option>`;
  const form=open?`<div class="card addbox"><div class="xgrid">
    <div style="grid-column:1/-1"><label>Tasks (one per line; numbered automatically)</label><textarea id="ntTask" rows="3" placeholder="First task&#10;Second task"></textarea></div>
    <div><label>Add to</label><select id="ntGroup">${opts}</select></div><div><label for="ntKind">Default kind</label><select id="ntKind">${kindOpts('homework')}</select></div>
    <div id="ntTaskKinds" style="grid-column:1/-1"></div>
    <div id="ntNewBox" style="grid-column:1/-1;${groups.length?'display:none':''}"><div class="xgrid"><div><label>Неделя · от начала Block 1</label><input type="text" id="ntWeek" readonly placeholder="Week 5"></div></div><label style="margin-top:8px">Даты новых заданий</label><div class="dgrid">${dateInputs([], 'nd')}</div></div>
    <div style="grid-column:1/-1"><label>Link (optional; used for every task above that has no link of its own. Or write a link after a | on a line)</label><input type="text" id="ntLink" placeholder="https://"></div>
    <div><label>Points each</label><input type="number" id="ntPts" value="5" min="0"></div>
    <div style="grid-column:1/-1"><label>New block (optional)</label><input type="text" id="ntBlockNew" placeholder="${b?'leave empty: '+esc(b.name):'Block 1'}"></div></div>
    <p class="erow"><button class="btn" data-addtask="1">Add</button>${pl.blocks.length?'<button class="btn ghost" data-addclose="1">Close</button>':''}</p></div>`:'';
  return `<div class="addbar"><button class="btn" data-addopen="1">+ Add task</button></div>${form}`;
}
function individualRecipientUrl(audience,part){
  const url=new URL(QP.get('a'));
  url.searchParams.set('view','plans');
  url.searchParams.set('p',QP.get('p'));
  url.searchParams.set('audience',audience);
  if(part)url.searchParams.set('part',part);
  return url.href;
}
async function loadIndividualReportDetails(details){
  if(!details.open||details.dataset.reportState==='loading'||details.dataset.reportState==='loaded')return;
  const pl=P(),audience=details.dataset.individualReport,key=pl.id+'|'+audience;
  const body=details.querySelector('[data-individual-report-body]');
  details.dataset.reportState='loading';
  body.textContent=STUDENT&&!PARENT?'Loading reports…':'Загружаем отчёты…';
  try{
    if(!individualReportCache.has(key)){
      const response=await fetchT(individualRecipientUrl(audience,'reports'),{},25000);
      const result=await response.json();
      if(!result.ok||!Array.isArray(result.data?.reports)||result.data.reports.some(r=>r.plan!==pl.id))throw Error('Не удалось загрузить отчёты.');
      individualReportCache.set(key,result.data.reports);
    }
    body.innerHTML=AngleParentReports.panel(individualReportOptions(pl,audience));
    details.dataset.reportState='loaded';
  }catch(_){
    details.dataset.reportState='error';
    body.innerHTML=`<p>${STUDENT&&!PARENT?'Could not load reports.':'Не удалось загрузить отчёты.'} <button class="btn ghost" type="button" data-individual-report-retry>${STUDENT&&!PARENT?'Try again':'Повторить'}</button></p>`;
  }
}
document.addEventListener('toggle',event=>{
  const details=event.target;
  if(details.matches?.('details[data-individual-report]')&&details.open)loadIndividualReportDetails(details);
},true);
document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-individual-report-retry]');
  if(button)loadIndividualReportDetails(button.closest('details[data-individual-report]'));
});
function individualReportOptions(pl,audience=PARENT?'parent':'student'){
  const url=new URL(location.pathname,location.origin),api=STUDENT?QP.get('a'):cfg.url,key=STUDENT?QP.get('p'):pl.key;
  if(api&&key){url.searchParams.set('a',api);url.searchParams.set('p',key);if(audience==='parent')url.searchParams.set('parent','1');else url.searchParams.set('view','feedback')}
  return {id:'plan|'+pl.id+'|'+audience,name:pl.student,course:pl.title,audience,english:STUDENT&&!PARENT,
    webEdition:(/^emp-/.test(pl.id)||pl.id==='ege-maria')&&audience==='student',
    shareUrl:api&&key?url.href:'',
    reports:(individualReportCache.get(pl.id+'|'+audience)||D.reports||[]).filter(r=>r.plan===pl.id&&((audience==='student')===String(r.id||'').startsWith('feedback|')))
  };
}
function individualReport(pl,audience=PARENT?'parent':'student'){
  if(!window.AngleParentReports)return '';
  if(!D.reportsDeferred||individualReportCache.has(pl.id+'|'+audience))return AngleParentReports.panel(individualReportOptions(pl,audience));
  if(audience==='student')queueMicrotask(()=>{
    const details=document.querySelector('details[data-individual-report="student"][open]');
    if(details)loadIndividualReportDetails(details);
  });
  return `<details data-individual-report="${esc(audience)}"${audience==='student'?' open':''}><summary class="btn ghost">${audience==='parent'?'Отчёты для родителей':STUDENT?'Personal feedback':'Личный фидбек'}</summary><div data-individual-report-body></div></details>`;
}
function individualShare(pl){return window.AngleParentReports?.shareButton?AngleParentReports.shareButton(individualReportOptions(pl,'student')):''}
// date is the lesson date; when is a task deadline and must not exclude assigned homework.
function lessonHasStarted(task,asOf=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Moscow'})){
  const dates=dateParts(task.date).map(trackerDateISO).filter(Boolean);
  return !dates.length||dates.some(date=>date<=asOf);
}
// Universal submission rule: count assigned tasks, never syllabus size or task points.
// A future deadline does not undo assignment; future lesson drafts are not assignments.
function assignedPlanTasks(pl){
  return pl.blocks.flatMap(b=>b.tasks).filter(t=>!['n/a','na'].includes(String(t.status||'').trim().toLowerCase())&&lessonHasStarted(t));
}
function individualMetrics(pl){
  const assigned=assignedPlanTasks(pl),done=assigned.filter(t=>t.status==='✓');
  const ratings=(pl.ratings||[]).filter(r=>Number(r.score)>=1&&Number(r.score)<=3);
  const quality=ratings.filter(r=>r.kind==='quality'),activity=ratings.filter(r=>(r.kind||'activity')==='activity');
  const avg=rows=>rows.length?rows.reduce((sum,r)=>sum+Number(r.score),0)/rows.length/3:null;
  const scores=done.map(t=>String(t.note||'').match(/^(?:Worksheet|MEE)\s+(\d{1,3})%/i)).filter(Boolean).map(m=>Number(m[1])).filter(n=>n<=100);
  return {sub:assigned.length?done.length/assigned.length:null,done:done.length,total:assigned.length,quality:quality.length?avg(quality):scores.length?scores.reduce((a,b)=>a+b,0)/scores.length/100:null,qualityLabel:quality.length?'оценка преподавателя':'средний результат проверенных онлайн-работ',activity:avg(activity)};
}
function individualRings(pl){
  const m=individualMetrics(pl),circle=(value,radius,color)=>{const length=2*Math.PI*radius,v=Math.max(0,Math.min(1,value||0));return `<circle cx="60" cy="60" r="${radius}" fill="none" stroke="${color}" stroke-opacity=".18" stroke-width="10"/><circle cx="60" cy="60" r="${radius}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${length*v} ${length}" transform="rotate(-90 60 60)"/>`};
  const en=STUDENT&&!PARENT;
  const submitted=en?'Tasks submitted':'Сдано заданий',quality=en?'Quality of work':'Качество работы',activity=en?'Class participation':'Работа на уроке';
  const unrated=en?'not yet rated':'оценка пока не добавлена';
  return `<div class="scard-top">${window.AngleRings3D?window.AngleRings3D.svg([m.sub,m.quality,m.activity],{label:`${submitted}: ${fmt(m.sub)}; ${quality}: ${fmt(m.quality)}; ${activity}: ${fmt(m.activity)}`}):`<svg viewBox="0 0 120 120" width="132" height="132" style="flex:none" role="img" aria-label="${submitted}: ${fmt(m.sub)}; ${quality}: ${fmt(m.quality)}; ${activity}: ${fmt(m.activity)}">${circle(m.sub,50,'#6b21a8')}${circle(m.quality,36,'#eab308')}${circle(m.activity,22,'#0f766e')}</svg>`}<div class="who"><h3>${esc(pl.student)}</h3><div>${esc(pl.title)}</div><div><b style="color:#6b21a8">●</b> ${submitted}: <b>${fmt(m.sub)}</b> (${m.done} ${en?'of':'из'} ${m.total})</div><div><b style="color:#eab308">●</b> ${quality}: <b>${fmt(m.quality)}</b> (${m.quality===null?unrated:en?(m.qualityLabel==='оценка преподавателя'?'teacher rating':'average score on marked online work'):m.qualityLabel})</div><div><b style="color:#0f766e">●</b> ${activity}: <b>${fmt(m.activity)}</b>${m.activity===null?` (${unrated})`:''}</div></div></div>`;
}
function individualRatings(pl){
  if(STUDENT)return '';
  const labels={quality:['Нужно внимательнее','Хорошо','Отлично'],activity:['Нужна поддержка','Работает стабильно','Активно участвует']};
  return `<div class="individual-ratings" data-plan-ratings="${esc(pl.id)}"><p class="sub">Оценки преподавателя · <label>За уроки: <select data-plan-lessons>${[1,2,3,4].map(n=>`<option value="${n}"${n===3?' selected':''}>${n}</option>`).join('')}</select></label></p>${['quality','activity'].map(kind=>{const last=(pl.ratings||[]).filter(r=>(r.kind||'activity')===kind).slice(-1)[0];return `<div class="sel"><b>${kind==='quality'?'Качество работы':'Работа на уроке'}</b>${[1,2,3].map(value=>`<button class="chip ${Number(last?.score)===value?'on':''}" aria-pressed="${Number(last?.score)===value}" data-plan-rating="${kind}|${value}" aria-label="${kind==='quality'?'Качество':'Активность'}: ${value}">${value} · ${labels[kind][value-1]}</button>`).join('')}</div>`}).join('')}<p class="sub" role="status" data-plan-rating-status></p></div>`;
}
function parentProgressCard(pl){
  const rows=[...pl.blocks].reverse().map(b=>{const tasks=b.tasks.filter(t=>lessonHasStarted(t));if(!tasks.length)return '';const s=score(tasks);return `<div class="srow"><div class="t">${esc(b.name.replace(/^Block\s+/,'Блок '))}<small>Подтверждено: ${s.done} из ${s.n} заданий · ${s.e} из ${s.p} баллов${s.wait?` · ожидает проверки: ${s.wait}`:''}</small></div><span class="${pcClass(s.r)} bigpc">${fmt(s.r)}</span></div>`}).join('');
  return `${individualRings(pl)}<p class="sub">Процент сдачи рассчитан только от заданных работ, а не от всей программы. Назначенные работы с будущим сроком сдачи входят в расчёт; предварительный план будущих уроков и N/A — нет. Работы, ожидающие проверки, пока не засчитываются как сданные.</p>${rows||'<p class="sub">Задания пока не добавлены.</p>'}${individualReport(pl,'parent')}${individualRatings(pl)}`;
}
function openPlanAssessment(pl){
  if(STUDENT)return;
  const dialog=$('#cardDlg');dialog.dataset.planAssessment=pl.id;
  $('#cardBody').innerHTML=`<button class="iconbtn close" onclick="cardDlg.close()" aria-label="Закрыть">✕</button><h2>Оценки за уроки</h2>${individualRings(pl)}${individualRatings(pl)}`;
  if(!dialog.open)dialog.showModal();
}
function openParentProgress(pl){
  const dialog=$('#cardDlg');delete dialog.dataset.planAssessment;
  $('#cardBody').innerHTML=`<button class="iconbtn close" onclick="cardDlg.close()" aria-label="Закрыть">✕</button><div class="brandline"><b>ANGLE · HOMEWORK PROGRESS</b></div>${parentProgressCard(pl)}<p><button class="btn ghost" data-parent-link="${esc(pl.id)}">Копировать ссылку родителям</button></p>`;
  if(!dialog.open)dialog.showModal();
}
const personalOnly=pl=>/^emp-/.test(pl.id)||/^(?:Лена|Елена)(?:\s|$)/i.test(pl.student);
function studentProgressCard(pl){
  const current=pl.blocks[pl.blocks.length-1],tasks=(current?.tasks||[]).filter(t=>lessonHasStarted(t));
  const sc=score(tasks);
  const summary=current?`<div class="srow"><div class="t">${esc(blockLabel(current.name))}<small>${sc.done} of ${sc.n} confirmed · ${sc.e} of ${sc.p} points${sc.wait?` · ${sc.wait} waiting for review`:''}</small></div><span class="${pcClass(sc.r)} bigpc">${fmt(sc.r)}</span></div>`:'';
  return `${individualRings(pl)}${summary}${individualReport(pl,'student')}`;
}
function openStudentReports(pl){
  if(STUDENT)return;delete $('#cardDlg').dataset.planAssessment;
  $('#cardBody').innerHTML=`<button class="iconbtn close" onclick="cardDlg.close()" aria-label="Закрыть">✕</button><h2>Личный фидбек</h2>${studentProgressCard(pl)}`;
  if(!$('#cardDlg').open)$('#cardDlg').showModal();
}
function viewSummary(pl){
  if(STUDENT)return `<div class="card">${studentProgressCard(pl)}</div>`;
  const o=planScore(pl);
  const rows=[...pl.blocks].reverse().map(b=>{const s=score(b.tasks);return `<div class="srow"><div class="t">${esc(blockLabel(b.name))}<small>${`${s.done} of ${s.n} confirmed`}${s.wait?` · ${s.wait} waiting`:''} · ${`${s.e} of ${s.p} points`}</small></div><span class="${pcClass(s.r)} bigpc">${fmt(s.r)}</span></div>`}).join('');
  const link=STUDENT?'':`<p style="margin:14px 0 0"><button class="btn ghost" data-plink="1">Copy student link</button></p>`;
  return `<div class="card">${individualRings(pl)}${rows}${individualReport(pl)}${individualRatings(pl)}${link}</div>`;
}
const legend=()=>`<div class="legend2"><span><i class="st"></i>not done</span><span><i class="st sug">?</i>${STUDENT?'waiting for review':'student suggests'}</span><span><i class="st ok">✓</i>confirmed by teacher</span><span><i class="st partial">◐</i>${STUDENT?'started — continue':'начато — продолжить'}</span><span class="sep"></span><span><i class="kd k-before"></i>before the lesson</span><span><i class="kd k-classwork"></i>classwork</span><span><i class="kd k-homework"></i>homework</span></div>`;
function currentHomeworkTab(plan, newestFirst, asOf){
  const current=newestFirst.find(i=>plan.blocks[i].tasks.some(task=>task.status!=='N/A'&&lessonHasStarted(task,asOf)));
  const index=current??newestFirst[0];
  return index===undefined?'sum':'b'+index;
}
function render(){
  if(!D.plans.length){$('#view').innerHTML='<div class="card empty">No plans found for this page. Add them in the Google Sheet (Plans tab).</div>';return}
  if(!P())ui.plan=D.plans[0].id;
  const pl=P();
  if(STUDENT&&!PARENT&&QP.get('view')==='feedback'){
    $('#courses').innerHTML='';$('#tabs').innerHTML='';$('#sub').textContent='Personal feedback';
    const trackerUrl=new URL(location.href);
    ['view','report'].forEach(key=>trackerUrl.searchParams.delete(key));
    $('#view').innerHTML=`<p><a class="btn ghost" href="${esc(trackerUrl.href)}">Back to homework</a></p><div class="card">${studentProgressCard(pl)}</div>`;return;
  }
  if(PARENT){
    $('#courses').innerHTML='';$('#tabs').innerHTML='';$('#sub').textContent='Homework progress';
    $('#view').innerHTML=`<div class="card">${window.AngleRewards?.panel(pl.rewards)||''}${parentProgressCard(pl)}</div>`;return;
  }
  $('#courses').innerHTML=STUDENT||D.plans.length<2?'':D.plans.map(p=>`<button class="pill ${p.id===ui.plan?'on':''}" data-plan="${esc(p.id)}">${esc(p.student)} · ${esc(p.title)}</button>`).join('');
  const order=pl.blocks.map((_,i)=>i).reverse();            // newest block first
  const tabs=[...order.map(i=>({k:'b'+i,l:blockLabel(pl.blocks[i].name)})),{k:'sum',l:STUDENT?'Report':'Summary',w:1}];
  if(STUDENT&&!studentTabChosen)ui.tab=currentHomeworkTab(pl,order);
  else if(!tabs.some(t=>t.k===ui.tab))ui.tab=tabs[0].k;
  if(!pl.blocks.length)ui.tab='sum';
  const wait=planScore(pl).wait;
  const rv=STUDENT?'':`<button class="tab wide rv ${ui.review?'on':''} ${wait?'has':''}" data-review="1">To review${wait?` (${wait})`:''}</button>`;
  $('#tabs').innerHTML=tabs.map(t=>`<button class="tab ${t.w?'wide':''} ${!ui.review&&t.k===ui.tab?'on':''}" data-tab="${t.k}">${esc(t.l)}</button>`).join('')+rv;
  $('#sub').textContent=STUDENT?'Homework progress':pl.student+' · teacher panel';
  if(!STUDENT)LS.set('angleTracker.iui2',{plan:ui.plan,tab:ui.tab,review:ui.review});
  let html='';
  if(ui.review&&!STUDENT){
    html=order.map(i=>viewBlock(pl,i,true)).join('')||'<div class="card empty">Nothing waiting for review.</div>';
  }else if(ui.tab==='sum'){html=(STUDENT?'':addBar(pl,-1))+viewSummary(pl)}
  else{const bi=parseInt(ui.tab.slice(1));html=(STUDENT?`<div class="card hint">Tap the circle when you finish a task. Your teacher will check it and confirm it.</div>`:addBar(pl,bi))+legend()+viewBlock(pl,bi,false)}
  if(!STUDENT)html=`<div class="report-teacher-actions"><button class="btn" data-student-reports>Личный фидбек</button><button class="btn ghost" data-plan-assessment>Оценки</button><details class="tracker-menu"><summary class="btn ghost">Ссылки и отчёты</summary><div class="erow" style="padding:12px;display:flex;gap:8px;flex-wrap:wrap"> ${individualShare(pl)} <button class="btn ghost" data-plink="1">Копировать ссылку на задания</button>${personalOnly(pl)?'':` <button class="btn ghost" data-parent-card>Отчёт для родителей</button> <button class="btn ghost" data-parent-link="${esc(pl.id)}">Копировать ссылку родителям</button>`}</div></details></div>`+html;
  $('#view').innerHTML=(window.AngleRewards?.panel(pl.rewards)||'')+(!STUDENT&&pl.rewards?'<button class="btn ghost" data-reward-sync>Обновить награды</button><button class="btn ghost" data-reward-manual>Выдать звезду</button>':'')+html;
}

/* ---------- events ---------- */
const find=s=>{const [bi,n]=s.split('|');const b=P().blocks[+bi];return{b,t:b.tasks.find(x=>x.n===+n)}};
const taskUid=t=>(D.stableTaskIds||STUDENT)?t.uid||'':'';
const setF=(b,t,field,value)=>{const identity={task:t.task,link:t.link};t[field]=value;if(field!=='week')send({a:'setTask',plan:P().id,block:b.name,n:t.n,uid:taskUid(t),field,value,identity})};
function moveTaskDates(block,tasks,date){
  if(!D.moveTaskDates){
    tasks.forEach(task=>{if((task.date||'')!==date)setF(block,task,'date',date)});
    return true;
  }
  const dates=dateParts(date).map(trackerDateISO);
  if(dates.some(value=>!value)){toast('Укажите даты в календаре.');return false}
  const next=dates.join(' · ');
  const targets=tasks.filter(task=>(task.date||'')!==next);
  if(targets.length){
    send({a:'moveTaskDates',requestId:crypto.randomUUID(),plan:P().id,block:block.name,date:next,
      targets:targets.map(task=>({n:Number(task.n),uid:task.uid||'',task:task.task||'',link:task.link||'',date:task.date||''}))});
    targets.forEach(task=>{task.date=next});
  }
  return true;
}

function mkTask(b,o){const t={uid:D.stableTaskIds?'task-'+crypto.randomUUID():'',n:(b.tasks.reduce((m,x)=>Math.max(m,x.n),0)||0)+1,week:autoWeek(o.date)||o.week||'',date:o.date||'',when:'',unit:'',task:cleanTaskTitle(o.task),mode:'',link:o.link||'',points:o.points==null?5:o.points,status:'',note:'',kind:o.kind||'homework',suggested:''};
  b.tasks.push(t);send({a:'addTask',plan:P().id,block:b.name,task:t});return t}
document.addEventListener('click',e=>{
  if(e.target.closest('button[data-plan-assessment]')){openPlanAssessment(P());return}
  if(e.target.closest('[data-student-reports]')){openStudentReports(P());return}
  if(e.target.closest('[data-parent-card]')){if(!STUDENT)openParentProgress(P());return}
  const parentLink=e.target.closest('[data-parent-link]');
  if(parentLink&&!STUDENT){
    const pl=D.plans.find(p=>p.id===parentLink.dataset.parentLink);
    if(!live||!pl?.key){toast('Подключите таблицу и создайте родительский ключ.');return}
    const url=new URL(location.pathname,location.origin);url.searchParams.set('a',cfg.url);url.searchParams.set('p',pl.key);url.searchParams.set('parent','1');
    (navigator.clipboard?navigator.clipboard.writeText(url.href):Promise.reject()).then(()=>{toast('Ссылка для родителей скопирована');parentLink.textContent='Скопировано ✓'},()=>prompt('Ссылка для родителей',url.href));return;
  }
  if(PARENT)return; // Parent presentation has no task mutations or suggestions.
  const clearDate=e.target.closest('[data-date-clear]');
  if(clearDate){const input=clearDate.parentElement.querySelector('[data-date-picker]');input.value='';input.dataset.dateOriginal='';input.dataset.dateTouched='1';input.dispatchEvent(new Event('change',{bubbles:true}));input.focus();return}
  const calendarButton=e.target.closest('[data-calendar-open]');
  if(calendarButton){openTrackerCalendar(calendarButton.parentElement.querySelector('[data-date-picker]'));return}
  const picker=e.target.closest('input[data-date-picker]');
  if(picker){try{picker.showPicker?.()}catch{}return}
  const blockEdit=e.target.closest('[data-block-edit]');
  if(blockEdit&&!STUDENT){ui.blockEdit=Number(blockEdit.dataset.blockEdit);render();return}
  if(e.target.closest('[data-block-cancel]')&&!STUDENT){ui.blockEdit=null;render();return}
  const blockSave=e.target.closest('[data-block-save]');
  if(blockSave&&!STUDENT){
    const box=blockSave.closest('[data-block-form]'),b=P().blocks[Number(blockSave.dataset.blockSave)];if(!b)return;
    const date=readDates(box,'block-new-date');if(!date){toast('Укажите новую дату блока.');return}
    if(!moveTaskDates(b,b.tasks,date))return;
    ui.blockEdit=null;ui.gedit=null;render();toast(live?'Сохраняем даты заданий…':'Даты изменены у всех заданий блока.');return;
  }
  const blockDelete=e.target.closest('[data-block-delete]');
  if(blockDelete&&!STUDENT){
    const pl=P(),b=pl.blocks[Number(blockDelete.dataset.blockDelete)];if(!b)return;
    if(!confirm('Удалить весь блок «'+b.name+'» и все '+b.tasks.length+' заданий? Отменить удаление в трекере нельзя.'))return;
    pl.blocks=pl.blocks.filter(x=>x!==b);ui.blockEdit=null;ui.gedit=null;ui.tab=null;
    b.tasks.forEach(task=>send({a:'deleteTask',plan:pl.id,block:b.name,n:task.n,uid:taskUid(task)}));render();toast('Блок заданий удалён.');return;
  }
  const pn=e.target.closest('[data-plan]');if(pn){ui.plan=pn.dataset.plan;ui.tab=null;ui.review=false;render();return}
  if(e.target.closest('[data-review]')){ui.review=!ui.review;render();return}
  const tb=e.target.closest('[data-tab]');if(tb){if(STUDENT)studentTabChosen=true;ui.tab=tb.dataset.tab;ui.review=false;render();return}
  const tk=e.target.closest('[data-tk]');
  if(tk){const {b,t}=find(tk.dataset.tk);
    if(STUDENT){
      if(t.status==='✓'||t.status==='N/A')return;
      const v=t.suggested?'':today();t.suggested=v;
      send({a:'suggest',plan:P().id,block:b.name,n:t.n,uid:taskUid(t),value:v});
      toast(v?'Sent to your teacher for checking':'Suggestion removed');render();return}
    if(t.suggested&&t.status!=='✓'){setF(b,t,'status','✓');setF(b,t,'suggested','');render();return}   // confirm
    const cycle=t.kind==='classwork'?['','In progress','✓','N/A']:['','✓','N/A'];const nx=cycle[(cycle.indexOf(t.status||'')+1)%cycle.length];setF(b,t,'status',nx);if(nx==='✓'&&t.suggested)setF(b,t,'suggested','');render();return}
  const rt=e.target.closest('[data-ret]');
  if(rt&&!STUDENT){const {b,t}=find(rt.dataset.ret);setF(b,t,'suggested','');toast('Returned to the student');render();return}
  if(STUDENT){} else {
  const taskDate=e.target.closest('[data-task-date]');
  if(taskDate){
    const {b,t}=find(taskDate.dataset.taskDate),dlg=document.createElement('dialog');
    const current=dateParts(t.date),initial=current.length===1?trackerDateISO(current[0]):'';
    dlg.className='task-move-dialog';
    dlg.style.cssText='width:min(420px,calc(100vw - 40px));box-sizing:border-box;border:1px solid #b7a7c7;border-radius:16px;padding:20px;background:#faf7ff;color:#42304f';
    dlg.innerHTML=`<style>.task-move-dialog form{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;margin:0}.task-move-dialog #moveTaskDate{display:block;appearance:none;-webkit-appearance:none;width:100%;min-width:0;max-width:100%;box-sizing:border-box;height:44px;font-size:16px;text-align:left;margin:0}.task-move-dialog #moveTaskDate::-webkit-date-and-time-value{text-align:left;min-height:1.2em}.task-move-dialog .erow{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0}.task-move-dialog p{overflow-wrap:anywhere}</style><form method="dialog"><h2 style="margin-top:0">Move task</h2><p>${esc(cleanTaskTitle(t.task))}</p><p class="sub">Current dates: ${esc(trackerDatesLabel(t.date)||'Not set')}</p><label for="moveTaskDate">New date</label><input id="moveTaskDate" type="date" required value="${esc(initial)}" style="width:100%;box-sizing:border-box"><p class="erow"><button class="btn" type="submit">Move task</button><button class="btn ghost" type="button" data-move-cancel>Cancel</button></p></form>`;
    dlg.querySelector('form').addEventListener('submit',event=>{event.preventDefault();const date=dlg.querySelector('input').value;if(!date)return;const week=autoWeek(date);if((t.week||'')!==week)setF(b,t,'week',week);if((t.date||'')!==date)setF(b,t,'date',date);dlg.close();render();toast('Task moved')});
    dlg.querySelector('[data-move-cancel]').addEventListener('click',()=>dlg.close());
    dlg.addEventListener('close',()=>dlg.remove(),{once:true});document.body.appendChild(dlg);dlg.showModal();dlg.querySelector('input').focus();return;
  }
  const en=e.target.closest('[data-en]');
  if(en){ui.tedit=ui.tedit===en.dataset.en?null:en.dataset.en;render();return}
  if(e.target.closest('[data-tcancel]')){ui.tedit=null;render();return}
  const ts=e.target.closest('[data-tsave]');
  if(ts){const box=ts.closest('[data-te]'),{b,t}=find(box.dataset.te);
    box.querySelectorAll('[data-f]').forEach(inp=>{if(inp.type==='radio'&&!inp.checked)return;const f=inp.dataset.f;let v=inp.value.trim();if(f==='points')v=+v||0;if(f==='task')v=cleanTaskTitle(v);if(f==='task'&&!v){toast('The task cannot be empty');return}if(String(t[f]??'')!==String(v))setF(b,t,f,v)});
    const date=box.querySelector('[data-single-task-date]')?.value;
    if(date){const week=autoWeek(date);if((t.week||'')!==week)setF(b,t,'week',week);if((t.date||'')!==date)setF(b,t,'date',date)}
    ui.tedit=null;toast('Saved');render();return}
  const td=e.target.closest('[data-tdel]');
  if(td){const {b,t}=find(td.closest('[data-te]').dataset.te);if(!confirm('Delete this task? This cannot be undone.'))return;
    b.tasks=b.tasks.filter(x=>x!==t);send({a:'deleteTask',plan:P().id,block:b.name,n:t.n,uid:taskUid(t)});
    if(!b.tasks.length){P().blocks=P().blocks.filter(x=>x!==b);ui.tab=null}
    ui.tedit=null;toast('Task deleted');render();return}
  const ge=e.target.closest('[data-gedit]');
  if(ge){ui.gedit=ui.gedit===ge.dataset.gedit?null:ge.dataset.gedit;render();return}
  if(e.target.closest('[data-gcancel]')){ui.gedit=null;render();return}
  const gs=e.target.closest('[data-gsave]');
  if(gs){const box=gs.closest('[data-ge]'),[bi,k]=box.dataset.ge.split('|'),b=P().blocks[+bi],key=decodeURIComponent(k);
    const date=readDates(box,'gd');
    const targets=b.tasks.filter(t=>gKey(t)===key);
    if(targets.length>1&&targets.some(t=>(t.date||'')!==date)&&!confirm('Изменить даты всех '+targets.length+' заданий этой группы? Для одного задания нажмите «Task date» в его строке.'))return;
    if(!moveTaskDates(b,targets,date))return;
    ui.gedit=null;toast(live?'Сохраняем даты заданий…':'Даты обновлены');render();return}
  const gd=e.target.closest('[data-gdel]');
  if(gd){const [bi,k]=gd.closest('[data-ge]').dataset.ge.split('|'),b=P().blocks[+bi],key=decodeURIComponent(k),del=b.tasks.filter(t=>gKey(t)===key);
    if(!confirm('Delete all '+del.length+' tasks of this block? This cannot be undone.'))return;
    del.forEach(t=>send({a:'deleteTask',plan:P().id,block:b.name,n:t.n,uid:taskUid(t)}));b.tasks=b.tasks.filter(t=>gKey(t)!==key);
    if(!b.tasks.length){P().blocks=P().blocks.filter(x=>x!==b);ui.tab=null}
    ui.gedit=null;toast('Deleted');render();return}
  if(e.target.closest('[data-addopen]')){ui.addOpen=!ui.addOpen;render();const i=$('#ntTask');if(i)i.focus();return}
  if(e.target.closest('[data-addclose]')){ui.addOpen=false;render();return}
  const gg=e.target.closest('[data-gaddgo]');
  if(gg){const box=gg.closest('[data-gadd]'),[bi,k]=box.dataset.gadd.split('|'),b=P().blocks[+bi],key=decodeURIComponent(k),src=b.tasks.find(t=>gKey(t)===key),inp=box.querySelector('[data-gaddt]');
    const txt=inp.value.trim();if(!txt){toast('Write the task first');return}
    mkTask(b,{task:txt,kind:box.querySelector('[data-gaddk]').value,points:5,week:src?src.week:'',date:src?src.date:'',link:box.querySelector('[data-gaddl]').value.trim()});render();return}
  const ad=e.target.closest('[data-addtask]');
  if(ad){const lines=batchTasks($('#ntTask').value);if(!lines.length){toast('Write the task first');return}
    const bnew=$('#ntBlockNew').value.trim();let b=bnew?P().blocks.find(x=>x.name===bnew):(ui.tab&&ui.tab[0]==='b'?P().blocks[parseInt(ui.tab.slice(1))]:null);
    if(!b){b={name:bnew||'Block 1',tasks:[]};P().blocks.push(b)}
    const gv=$('#ntGroup').value;let week='',date='';
    if(gv==='__new'||bnew){date=readDates(document,'nd');week=autoWeek(date)}else{const [w,d]=gv.split('|');week=w;date=d}
    const link0=$('#ntLink').value.trim();
    renderBatchKinds($('#ntTask'));
    lines.forEach(({task,link},index)=>{
      const kind=$('#ntKind'+index).value||$('#ntKind').value;
      mkTask(b,{task,kind,points:+$('#ntPts').value||0,week,date,link:link||link0});
    });
    ui.tab='b'+P().blocks.indexOf(b);ui.review=false;ui.addOpen=false;toast(lines.length+' task'+(lines.length>1?'s':'')+' added');render();return}
  }
  if(e.target.closest('[data-plink]')){const pl=P();
    if(!live||!pl.key){toast('Connect the Google Sheet and run makeParentKeys first');return}
    const url=location.origin+location.pathname+'?a='+encodeURIComponent(cfg.url)+'&p='+encodeURIComponent(pl.key);
    const b=e.target.closest('[data-plink]');
    (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(()=>{toast('Student link copied');b.textContent='Copied ✓'},()=>{prompt('Copy this link',url)});return}
  if(e.target.id==='cfgLink'){const c=LS.get('angleTracker.cfg',{url:'',token:''});if(!c.url||!c.token){toast('Connect the sheet first');return}const link=location.origin+location.pathname+'?s='+setupCode(c);(navigator.clipboard?navigator.clipboard.writeText(link):Promise.reject()).then(()=>toast('Setup link copied. Send it to yourself.'),()=>{prompt('Copy this link',link)});return}
  if(e.target.id==='cfgCodeGo'){const c=readSetup($('#cfgCode').value);if(!c){toast('This is not a valid setup link or code');return}LS.set('angleTracker.cfg',c);location.reload();return}
  if(e.target.id==='gear'){addSetupUI();$('#cfgUrl').value=cfg.url||'';$('#cfgTok').value=cfg.token||'';$('#setDlg').showModal();return}
  if(e.target.id==='cfgSave'){LS.set('angleTracker.cfg',{url:$('#cfgUrl').value.trim(),token:$('#cfgTok').value.trim()});location.reload();return}
  if(e.target.id==='cfgDemo'){LS.del('angleTracker.idemo2');LS.del('angleTracker.ireports');LS.del('angleTracker.iui2');location.reload();return}
});
document.addEventListener('input',e=>{
  if(e.target.id==='ntTask')renderBatchKinds(e.target);
});
document.addEventListener('change',e=>{
  if(e.target.matches('[data-date-picker]')){
    const form=e.target.closest('.gedit,.tnew,#ntNewBox');
    if(form){const label=form.querySelector('.gw,.tw,#ntWeek');if(label)label.value=autoWeek(Array.from(form.querySelectorAll('[data-date-picker]')).map(i=>i.value).filter(Boolean).join(' · '));}
  }

  if(e.target.matches('[data-date-picker]'))e.target.dataset.dateTouched='1';
  if(e.target.matches('[data-tgroup]')){const nb=e.target.closest('.tedit').querySelector('.tnew');nb.style.display=e.target.value==='__new'?'':'none'}
  if(e.target.id==='ntGroup'){const nb=$('#ntNewBox');if(nb)nb.style.display=e.target.value==='__new'?'':'none'}
});
document.addEventListener('input',e=>{if(e.target.matches('[data-date-picker]'))e.target.dataset.dateTouched='1'});

document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-gaddt],[data-gaddl]')){e.preventDefault();e.target.closest('[data-gadd]').querySelector('[data-gaddgo]').click()}});

/* ---------- boot ---------- */
(async function(){
  document.body.classList.add('ind');
  if(STUDENT){document.body.classList.add('parent');document.documentElement.lang='ru';document.title='ANGLE · Homework progress';if($('.title')?.firstChild)$('.title').firstChild.textContent='Homework tracker';}
  else if(!live)$('#banner').innerHTML='<div class="banner">Demo data. Nothing is saved to Google Sheets. Open ⚙ to connect your sheet.</div>';
  try{
    $('#view').innerHTML=`<div class="card tracker-loading" role="status"><b>${STUDENT&&!PARENT?'Loading tasks…':'Загружаем задания…'}</b><p>${STUDENT&&!PARENT?'Connecting to the tracker. If this device has a saved copy, it will appear first.':'Подключаемся к таблице. Сохранённые данные появятся сразу, если они есть на этом устройстве.'}</p></div>`;setSync('busy','Loading…');const slow=setTimeout(()=>setSync('busy','Still loading…'),6000);let d;try{
      const initialRequest=Store.load();initialRequest.catch(()=>{});
      if(!live&&!STUDENT)d=await initialRequest;
      else{
        const {loadWithPreview}=await import('/assets/tracker/loading.js?v=2');
        d=await loadWithPreview({identity:['individual',STUDENT?'student':'teacher',STUDENT?QP.get('a'):cfg.url,STUDENT?QP.get('p'):cfg.token,WANT,INDIVIDUAL_CORE_PILOT?'core':'full',PARENT?'parent':'student'],load:()=>initialRequest,preview:data=>{D={stableTaskIds:data.stableTaskIds===true,moveTaskDates:data.moveTaskDates===true,reportsDeferred:data.reportsDeferred===true,reports:data.reports||[],plans:newestFirst((data.plans||[]).filter(p=>STUDENT||!WANT.length||WANT.includes(p.id)))};render();}});
      }
    }finally{clearTimeout(slow)}
    d.plans=d.plans||[];
    if(live&&!STUDENT)for(const np of (window.TRACKER_NEW_PLANS||[]))if(!d.plans.some(p=>p.id===np.id)){d.plans.push({id:np.id,student:np.student,title:np.title,key:'',blocks:[]});send({a:'addPlan',id:np.id,student:np.student,title:np.title,folder:np.folder||''})}
    D={stableTaskIds:d.stableTaskIds===true,moveTaskDates:d.moveTaskDates===true,reportsDeferred:d.reportsDeferred===true,reports:d.reports||[],plans:newestFirst((d.plans||[]).filter(p=>STUDENT||!WANT.length||WANT.includes(p.id)))};
    setSync(live||STUDENT?'ok':'','');$('#syncTxt').textContent=live||STUDENT?'Synced':'Demo';
    if(!PARENT&&(live||STUDENT)){queueReady=true;flush()}
  }catch(e){if(e.previewShown){setSync('err','Offline · saved copy');if(!PARENT){queueReady=true;flush()}return}$('#view').innerHTML=`<div class="card empty"><b>Could not load data.</b><br>${esc(e.message)}${STUDENT?'':'<br><br>Check the URL and token in ⚙.'}${retryBtn}</div>`;setSync('err','Offline');return}
  render();
document.addEventListener('click',e=>{if(!e.target.closest('[data-reward-manual]')||!live||STUDENT)return;const pl=P();window.AngleManualReward?.open({students:[{id:pl.id,name:pl.student}],course:'plan',url:cfg.url,token:cfg.token,onSaved:scheduleIndividualRewards});});
})();
// Independent of Safari showPicker support: an explicit, touch-friendly month grid.
function openTrackerCalendar(input){
  let cursor=new Date((input.value||today())+'T12:00:00');
  const dialog=document.createElement('dialog');dialog.className='tracker-calendar';dialog.setAttribute('aria-label','Выбор даты');
  const close=()=>{dialog.close();dialog.remove();input.focus()};
  function draw(){
    const year=cursor.getFullYear(),month=cursor.getMonth(),count=new Date(year,month+1,0).getDate(),offset=(new Date(year,month,1).getDay()+6)%7;
    const iso=day=>`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    dialog.innerHTML=`<div class="calendar-head"><button type="button" data-month="-1" aria-label="Предыдущий месяц">‹</button><strong>${cursor.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})}</strong><button type="button" data-month="1" aria-label="Следующий месяц">›</button></div><div class="calendar-days">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>`<span>${d}</span>`).join('')}${'<span></span>'.repeat(offset)}${Array.from({length:count},(_,i)=>`<button type="button" data-day="${iso(i+1)}" aria-pressed="${iso(i+1)===input.value}">${i+1}</button>`).join('')}</div><button type="button" class="btn ghost" data-calendar-close>Закрыть</button>`;
  }
  dialog.addEventListener('click',e=>{
    const day=e.target.closest('[data-day]');if(day){input.value=day.dataset.day;input.dataset.dateTouched='1';input.dispatchEvent(new Event('change',{bubbles:true}));close();return}
    const month=e.target.closest('[data-month]');if(month){cursor=new Date(cursor.getFullYear(),cursor.getMonth()+Number(month.dataset.month),1);draw();return}
    if(e.target.closest('[data-calendar-close]'))close();
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});draw();document.body.appendChild(dialog);dialog.showModal();
}

// Tasks.n is the existing persisted sort key. Move one row with a unique numeric
// rank, addressing the write by its OLD key; all other fields stay on that row.
function moveTrackerTask(sourceKey,targetKey,after){
  if(STUDENT||sourceKey===targetKey)return;
  const {b,t}=find(sourceKey),target=find(targetKey);
  if(!b||!t||b!==target.b||!target.t||gKey(t)!==gKey(target.t))return;
  const items=b.tasks.filter(x=>gKey(x)===gKey(t)&&x!==t).sort((a,c)=>a.n-c.n);
  const at=items.indexOf(target.t)+(after?1:0);items.splice(at,0,t);
  const original=b.tasks.filter(x=>gKey(x)===gKey(t)).sort((a,c)=>a.n-c.n);
  if(items.every((x,i)=>x===original[i]))return;
  const otherRanks=b.tasks.filter(x=>x!==t).map(x=>x.n);
  const low=at?items[at-1].n:Math.max(items[1].n-2,...otherRanks.filter(n=>n<items[1].n));
  const high=at<items.length-1?items[at+1].n:Math.min(items[at-1].n+2,...otherRanks.filter(n=>n>items[at-1].n));
  let rank=low+(high-low)/2;
  while(b.tasks.some(x=>x.n===rank)&&rank>low&&rank<high)rank=low+(rank-low)/2;
  if(!(rank>low&&rank<high)){toast('Не удалось изменить порядок: обновите страницу.');return}
  const old=t.n;t.n=rank;b.tasks.sort((a,c)=>a.n-c.n);ui.tedit=null;
  send({a:'setTask',plan:P().id,block:b.name,n:old,uid:taskUid(t),field:'n',value:rank,identity:{task:t.task,link:t.link}});
  render();toast('Порядок заданий сохранён');
  document.querySelector(`[data-task-drag="${sourceKey.split('|')[0]}|${rank}"]`)?.focus({preventScroll:true});
}
let taskDrag=null;
function clearTaskDrag(){
  if(!taskDrag)return;
  taskDrag.row.classList.remove('task-dragging');
  document.querySelectorAll('.task-drop-before,.task-drop-after').forEach(x=>x.classList.remove('task-drop-before','task-drop-after'));
  cancelAnimationFrame(taskDrag.frame);taskDrag=null;
}
document.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('[data-task-drag]');
  if(!handle||STUDENT||e.button!==0)return;
  e.preventDefault();handle.setPointerCapture(e.pointerId);
  taskDrag={handle,row:handle.closest('[data-task-row]'),group:handle.closest('.wgrp'),key:handle.dataset.taskDrag,pointer:e.pointerId,x:e.clientX,y:e.clientY,startY:e.clientY,target:null,after:false,active:false};
  function scroll(){
    if(!taskDrag)return;
    if(taskDrag.active){const y=taskDrag.y,edge=80;window.scrollBy(0,y<edge?-12:y>innerHeight-edge?12:0)}
    taskDrag.frame=requestAnimationFrame(scroll);
  }
  taskDrag.frame=requestAnimationFrame(scroll);
});
document.addEventListener('pointermove',e=>{
  const d=taskDrag;if(!d||e.pointerId!==d.pointer)return;
  d.x=e.clientX;d.y=e.clientY;
  if(!d.active&&Math.abs(e.clientY-d.startY)<5)return;
  d.active=true;d.row.classList.add('task-dragging');e.preventDefault();
  document.querySelectorAll('.task-drop-before,.task-drop-after').forEach(x=>x.classList.remove('task-drop-before','task-drop-after'));
  const rows=[...d.group.querySelectorAll('[data-task-row]')].filter(x=>x!==d.row);
  d.target=rows.reduce((best,row)=>{const r=row.getBoundingClientRect(),distance=Math.abs(e.clientY-(r.top+r.height/2));return !best||distance<best.distance?{row,distance}:best},null)?.row;
  if(d.target){const r=d.target.getBoundingClientRect();d.after=e.clientY>r.top+r.height/2;d.target.classList.add(d.after?'task-drop-after':'task-drop-before')}
},{passive:false});
document.addEventListener('pointerup',e=>{
  const d=taskDrag;if(!d||e.pointerId!==d.pointer)return;
  const target=d.active&&d.target?.dataset.taskRow,after=d.after;clearTaskDrag();
  if(target)moveTrackerTask(d.key,target,after);
});
document.addEventListener('pointercancel',clearTaskDrag);
document.addEventListener('lostpointercapture',e=>{if(taskDrag&&e.pointerId===taskDrag.pointer)clearTaskDrag()});
document.addEventListener('keydown',e=>{
  const handle=e.target.closest('[data-task-drag]');if(!handle||STUDENT)return;
  if(e.key==='Escape'){clearTaskDrag();return}
  if(!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const rows=[...handle.closest('.wgrp').querySelectorAll('[data-task-row]')],at=rows.indexOf(handle.closest('[data-task-row]')),next=rows[at+(e.key==='ArrowUp'?-1:1)];
  if(next)moveTrackerTask(handle.dataset.taskDrag,next.dataset.taskRow,e.key==='ArrowDown');
});

document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-plan-rating]');if(!button||STUDENT)return;
  const root=button.closest('[data-plan-ratings]'),pl=D.plans.find(p=>p.id===root.dataset.planRatings);if(!pl)return;
  const [kind,value]=button.dataset.planRating.split('|'),status=root.querySelector('[data-plan-rating-status]');
  const rating={course:pl.id,student:pl.student,date:today(),lessons:Number(root.querySelector('[data-plan-lessons]').value),score:Number(value),kind,note:''};
  root.querySelectorAll('button').forEach(b=>b.disabled=true);status.textContent='Сохраняем…';
  try{
    if(live)await Store.write({a:'addActivity',...rating});
    (pl.ratings||(pl.ratings=[])).push(rating);
    if(!live)await Demo.write();
    const modal=$('#cardDlg').open;if(modal){if($('#cardDlg').dataset.planAssessment)openPlanAssessment(pl);else openParentProgress(pl)}else render();
    const feedback=document.querySelector(modal?'#cardBody [data-plan-rating-status]':'#view [data-plan-rating-status]');if(feedback)feedback.textContent='Оценка сохранена.';
  }catch(err){status.textContent='Не удалось сохранить оценку. Попробуйте ещё раз.';root.querySelectorAll('button').forEach(b=>b.disabled=false)}
});

let individualRewardTimer;
function scheduleIndividualRewards(){if(!live||!P()?.rewards)return;clearTimeout(individualRewardTimer);individualRewardTimer=setTimeout(async()=>{if(flushing||unstored.length){scheduleIndividualRewards();return;}try{const fresh=await Store.load();for(const plan of D.plans){const server=fresh.plans.find(p=>p.id===plan.id);if(server?.rewards){plan.rewards=server.rewards;window.AngleRewards?.refresh(plan.rewards);}}}catch{}},700);}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-reward-sync]');if(!b||!live||STUDENT||b.disabled)return;
 let status=document.querySelector('[data-reward-sync-status]');
 if(!status){status=document.createElement('p');status.dataset.rewardSyncStatus='';status.setAttribute('role','status');status.setAttribute('aria-live','polite');b.parentElement.insertAdjacentElement('afterend',status);}
 if(hasQueuedWrites()){status.textContent='Дождитесь сохранения изменений и нажмите ещё раз.';return;}
 const label=b.textContent;b.disabled=true;b.textContent='Обновляем…';b.setAttribute('aria-busy','true');
 status.textContent='Обновляем награды. Сервер может отвечать около минуты…';
 let synced=false;
 try{
  const response=await fetchT(cfg.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({a:'syncHomeworkRewards',token:cfg.token})}),result=await response.json();
  if(!result.ok)throw Error(result.error||'Ошибка синхронизации');synced=true;
  status.textContent='Награды проверены. Загружаем свежие звёзды…';
  const fresh=await Store.load();for(const plan of D.plans){const server=fresh.plans.find(p=>p.id===plan.id);if(server?.rewards){plan.rewards=server.rewards;window.AngleRewards?.refresh(plan.rewards);}}render();
  const message='Награды обновлены. Новых звёзд: '+Number(result.added||0)+'.';
  const current=document.querySelector('[data-reward-sync]');
  if(current&&!status.isConnected)current.parentElement.insertAdjacentElement('afterend',status);
  status.textContent=message;toast(message);
 }catch(err){status.textContent=synced?'Награды проверены, но свежие данные не загрузились. Нажмите ещё раз.':'Не удалось получить ответ сервера. Нажмите ещё раз: повторных звёзд не будет.';toast(status.textContent);}
 finally{b.disabled=false;b.textContent=label;b.removeAttribute('aria-busy');}
});
