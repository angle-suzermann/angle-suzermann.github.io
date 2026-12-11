/* Fast read-only preview while the authoritative sheet is loading. */
function groupSnapshot(key, value){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('angleTracker.groupSnapshots',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   const db=request.result;
   const tx=db.transaction('snapshots',value===undefined?'readonly':'readwrite');
   const store=tx.objectStore('snapshots');
   const row=value===undefined?store.get(key):store.put(value,key);
   tx.oncomplete=()=>{db.close();resolve(row.result);};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 });
}
export async function loadWithPreview({identity,load,preview,enabled=true,timeoutMs=90000,indexedCache=false}){
 let deadline;const request=Promise.race([Promise.resolve().then(load),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(new Error('Не удалось загрузить задания за 90 секунд. Проверьте соединение и нажмите Try again.')),timeoutMs);})]);
 // Attach a rejection handler immediately while deriving the private cache key.
 request.catch(()=>{});
 let key=null,cached=null,notice=null;
 const regions=['view','tabs','courses'].map(id=>document.getElementById(id)).filter(Boolean);
 function lock(value){regions.forEach(el=>{el.inert=value;});}
 try{
  try{if(enabled&&globalThis.crypto?.subtle){
   const digest=await Promise.race([crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(identity))),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Cache unavailable')),1500))]);
   key='angleTracker.snapshot.v1.'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   if(indexedCache){
    let timer;
    try{cached=await Promise.race([groupSnapshot(key),new Promise(resolve=>{timer=setTimeout(resolve,300);})]);}catch{}
    finally{clearTimeout(timer);}
   }
   if(!cached?.data||Date.now()-cached.time>=7*86400000){
    try{cached=JSON.parse(localStorage.getItem(key)||'null');}catch{}
   }
   if(cached?.data&&Date.now()-cached.time<7*86400000){
    try{
     preview(cached.data);lock(true);
     notice=document.createElement('div');notice.className='banner';notice.setAttribute('role','status');
     notice.textContent='Показана сохранённая копия от '+new Date(cached.time).toLocaleString('ru-RU')+'. Обновляем данные…';
     document.getElementById('banner')?.appendChild(notice);
    }catch{cached=null;lock(false);}
   }else cached=null;
  }
  }catch{cached=null;lock(false);}
  const view=document.getElementById('view');
  if(view&&!view.children.length)view.innerHTML='<div class="card tracker-loading" role="status"><b>Загружаем задания…</b><p>Подключаемся к таблице.</p></div>';
  const fresh=await request;
  if(key){
   const row={time:Date.now(),data:fresh};
   const saveLocal=()=>{try{localStorage.setItem(key,JSON.stringify(row));}catch{}};
   if(indexedCache)groupSnapshot(key,row).catch(saveLocal);
   else saveLocal();
  }
  notice?.remove();lock(false);return fresh;
 }catch(error){
  if(cached&&notice){
   notice.textContent='Не удалось обновить данные. Показана сохранённая копия от '+new Date(cached.time).toLocaleString('ru-RU')+'. Изменения недоступны. ';
   const retry=document.createElement('button');retry.className='btn ghost';retry.textContent='Повторить';retry.onclick=()=>location.reload();notice.appendChild(retry);
   error.previewShown=true;
  }else lock(false);
  throw error;
 }finally{clearTimeout(deadline);}
}
