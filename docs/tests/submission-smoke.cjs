// Isolated smoke test: no real mail, Sheets, tracker, or learner data.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.resolve(__dirname,'../../assets/tracker/submission-hook.js'),'utf8');
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r))};
async function setup({mail={success:true},tracker={ok:true,matched:true,suggested:true},offline=false}={}){
 const store=new Map(),nodes=new Map(),posts=[],mails=[]; let trackerResponse=tracker,down=offline;
 const make=()=>({style:{},textContent:'',children:[],setAttribute(){},appendChild(el){this.children.push(el)},remove(){nodes.delete(this.id)}});
 const document={title:'Synthetic lesson',addEventListener(){},querySelectorAll:()=>[],body:{appendChild:e=>nodes.set(e.id,e)},head:{appendChild(){}},getElementById:k=>nodes.get(k)||null,createElement:make,querySelector:s=>s.includes('course-id')?{content:'ege-test'}:s.includes('ws:title')?{content:'Synthetic lesson'}:s.includes('ws:course')?{content:'Demo Course'}:null};
 const window={addEventListener(){},angleOwnSendFallback:true,fetch:async(url,o)=>{if(String(url).includes('script.google')){posts.push(JSON.parse(o.body));if(down)throw Error('offline');return {ok:true,json:async()=>trackerResponse}};if(String(url).includes('web3forms')){mails.push(JSON.parse(o.body));return {ok:true,status:200,clone:()=>({json:async()=>mail})}};throw Error('Unexpected mocked URL')}};
 const c={window,document,navigator:{},URL,URLSearchParams,FormData,Response,JSON,Date,Math,console,setInterval(){},setTimeout(){return 1},clearTimeout(){},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},location:{pathname:'/demo/lesson/',hash:'',href:'https://demo.test/lesson'}};
 vm.createContext(c);vm.runInContext(src,c);await settle();
 return {posts,mails,queue:()=>JSON.parse(store.get('angle.pendingSubmissions.v1')||'[]'),parked:()=>JSON.parse(store.get('angle.rejectedSubmissions.v1')||'[]'),notice:()=>nodes.get('angleTrackerDelivery')?.textContent||'',send:async f=>{let err;try{await window.fetch('https://api.web3forms.com/submit',{method:'POST',body:JSON.stringify(f)})}catch(e){err=e}await settle();return err},recover:async()=>{trackerResponse={ok:true,matched:true,suggested:true};down=false;window.angleRetryRejectedSubmissions();await settle()}};
}
(async()=>{
 let x=await setup();assert.equal(await x.send({student:'Synthetic A',score_fraction:'28/42',score_percent:'67%'}),undefined);assert.equal(x.posts.length,1);assert.equal(x.posts[0].pct,67);assert.equal(x.queue().length,0);assert.match(x.notice(),/ждёт проверки/);console.log('PASS correct score and teacher review');
 x=await setup({mail:{success:false}});assert(await x.send({student:'Synthetic A',score:'8/12'}));assert.equal(x.posts.length,0);assert.equal(x.queue().length,0);console.log('PASS rejected email does not credit tracker');
 x=await setup({tracker:{ok:true,matched:false,reason:'student_not_found'}});await x.send({student:'Synthetic A',score:'8/12'});assert.equal(x.parked().length,1);assert.equal(x.queue().length,0);assert.match(x.notice(),/не нашёл ваше имя/);const old=JSON.stringify(x.parked()[0].payload);await x.recover();assert.equal(x.parked().length,0);assert.equal(x.queue().length,0);assert.equal(x.mails.length,1);assert.equal(JSON.stringify(x.posts.at(-1)),old);console.log('PASS missing learner, retry preserves payload and no second email');
 x=await setup({offline:true});await x.send({student:'Synthetic A',score:'8/12'});assert.equal(x.queue().length,1);assert.match(x.notice(),/временно недоступен/);console.log('PASS offline tracker keeps work queued');
 x=await setup();await x.send({student:'Synthetic A',lesson:'partial submission',score:'3/6'});assert.equal(x.posts[0].partial,true);assert.equal(x.posts[0].pct,50);console.log('PASS partial result');
 x=await setup();await x.send({student:'Synthetic A',angle_collab:true,writing:'demo'});assert.equal(x.posts.length,0);console.log('PASS collaborative writing excluded');
 x=await setup();await x.send({student:'Synthetic A',score:'First: 8/12; corrected: 12/12'});assert.equal(x.posts[0].pct,100);assert.match(x.posts[0].note,/First: 8\/12/);console.log('PASS corrected score');
 console.log('7/7 simulated cases. No real network calls.');
})().catch(e=>{console.error(e);process.exit(1)});
