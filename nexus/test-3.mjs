// Run: node nexus/test-3.mjs
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const tmp=mkdtempSync(join(tmpdir(),'nexus-test-'));
try{
 const source=readFileSync(new URL('./install.js',import.meta.url),'utf8');
 const begin=source.indexOf('const files = ')+'const files = '.length;
 const end=source.indexOf(';\n const managed',begin);
 const files=JSON.parse(source.slice(begin,end));
 writeFileSync(join(tmp,'package.json'),'{"type":"module"}');
 writeFileSync(join(tmp,'installer.mjs'),source);
 for(const [name,content] of Object.entries(files))writeFileSync(join(tmp,name),content.replace(/from '([^']+\.js)'/g,"from './$1'"));
const {placements,chooseTargets,nextDeadline,processLimit,rolling,expandTargets,budgetPool,xpFillBudget}=await import(pathToFileURL(join(tmp,'nexus-pipeline.js')));
const {cloudDecision}=await import(pathToFileURL(join(tmp,'nexus-cloud.js')));
const {main}=await import(pathToFileURL(join(tmp,'nexus-batch.js')));
const r=[1.7,1.75,1.75],pool=[{h:'A',free:50},{h:'B',free:100}];
let p=placements(pool,[[0,20,0],[1,30,500],[2,5,250],[2,5,750]],r);
assert(p);assert.equal(pool[0].free,50);assert.equal(p.placements.filter(j=>j.i===0).length,1);
assert.equal(placements(pool,[[0,100,0]],r),null);
assert.equal(nextDeadline(1000,3000,2000,250),3500);
assert.equal(nextDeadline(1000,5000,2000,250),5000);
assert.equal(processLimit(1141820),6000);assert.equal(processLimit(1141820,0,40),10000);assert.equal(processLimit(1141820,500,40),500);assert.equal(xpFillBudget(1000,200,300,95),450);assert.equal(budgetPool(pool,80).reduce((sum,p)=>sum+p.free,0),80);
assert.equal(chooseTargets([{host:'a',score:2,batchRam:50,time:1000},{host:'b',score:1,batchRam:50,time:1000}],10000,1000,250).length,2);
assert.equal(rolling([{time:0,h:0},{time:1000,h:50},{time:2000,h:200}],2000,1000,'h').rate,150);
const cc={enabled:true,cloud:true,hacking:true};
assert(!cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:2}},2000).ok);
assert(!cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:900,processes:99,limit:100,ramPressure:1}},2000).ok);
assert(cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:950,processes:50,limit:100,ramPressure:.5,expected:1000}},2000).ok);
assert(!cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:950,productiveRam:50,xpRam:900,processes:50,limit:100,ramPressure:1,expected:1000}},2000).ok);
async function simulate(useFormula,injectFailure,fill=false){
 const original=Date.now;let now=1000000,pid=50,actual=0,missing=false,failedExec=false;
 Date.now=()=>now;
 const config={root:false,enabled:true,hacking:true,mode:'adaptive',reserve:4,steal:25,formulas:useFormula,stock:false,cloud:false,xpFill:fill};
 if(fill===true){config.target='alpha';config.workerTargetUtilization=100;}
 if(fill==='warmup'){config.schedulerMaxProcesses=120;config.workerTargetUtilization=95;}
 const names=['home','cloud1','alpha','beta',...(fill==='warmup'?['gamma','delta','fastxp']:[])];
 const servers=Object.fromEntries(names.map(h=>[h,{hostname:h,moneyAvailable:h==='alpha'?1e8:h==='beta'?2e8:0,moneyMax:h==='alpha'?1e8:h==='beta'?2e8:0,minDifficulty:1,hackDifficulty:1,cpuCores:1,maxRam:h==='home'?5000:h==='cloud1'?5000:0}]));
 if(fill==='warmup'){
  for(const [h,max] of [['alpha',1e8],['beta',2e8],['gamma',8e7],['delta',6e7],['fastxp',1e6]])Object.assign(servers[h],{moneyMax:max,moneyAvailable:h==='fastxp'?max:max*.04,hackDifficulty:h==='fastxp'?1:6});
 }
 const jobs=new Map(),queue=[],reports=[];
 const fn=(f)=>f.includes('-h.js')?0:f.includes('-g.js')?1:2;
 const time=i=>[5000,16000,20000][i];
 const step=end=>{
  if(injectFailure&&!missing&&end>1021000&&jobs.size){const [id,j]=[...jobs.entries()].find(([,j])=>j.i===1)||[...jobs.entries()][0];jobs.delete(id);missing=true;}
  for(const [id,j] of [...jobs.entries()].sort((a,b)=>a[1].end-b[1].end)){
   if(j.end>end)continue;
   const s=servers[j.target];let amount=0;
   if(j.i===0){amount=s.moneyAvailable*Math.min(1,j.n*.02);s.moneyAvailable-=amount;s.hackDifficulty+=j.n*.002;actual+=amount;}
   else if(j.i===1){s.moneyAvailable=Math.min(s.moneyMax,s.moneyAvailable*1.02**j.n+j.n);s.hackDifficulty+=j.n*.004;}
   else s.hackDifficulty=Math.max(1,s.hackDifficulty-j.n*.05);
   jobs.delete(id);queue.push(JSON.stringify({pid:id,target:j.target,i:j.i,amount,time:j.end,deadline:j.deadline,error:''}));
  }
  now=end;
 };
 const ns={
  pid:7,disableLog(){},print(){},getResetInfo:()=>({currentNode:1,ownedSF:new Map()}),
  sleep:async ms=>{step(now+ms);if(now>1160000)throw Error('END');},
  port:{getHandle:()=>({clear:()=>queue.splice(0),isEmpty:()=>!queue.length,read:()=>queue.shift()})},
  read:f=>f==='nexus-settings.txt'?JSON.stringify(config):'',write:async(f,s)=>{if(f==='nexus-status.txt') reports.push(JSON.parse(s));},
  scan:h=>h==='home'?names.slice(1):['home'],hasRootAccess:()=>true,
  getServer:h=>({...servers[h]}),getServerMaxMoney:h=>servers[h].moneyMax,getServerMoneyAvailable:h=>h==='home'?actual:servers[h].moneyAvailable,
  getServerRequiredHackingLevel:()=>1,getHackingLevel:()=>100,getPlayer:()=>({skills:{hacking:100}}),
  getScriptRam:f=>f.includes('-h.js')?1.7:1.75,
  getServerMaxRam:h=>servers[h].maxRam,getServerUsedRam:h=>[...jobs.values()].filter(j=>j.host===h).reduce((x,j)=>x+j.n*(j.i===0?1.7:1.75),0),
  fileExists:f=>f==='Formulas.exe'?useFormula:true,scp:async()=>true,
  getWeakenTime:()=>20000,getHackTime:()=>5000,getGrowTime:()=>16000,
  hackAnalyze:()=>.02,hackAnalyzeChance:()=>1,growthAnalyze:(h,m)=>Math.log(m)/Math.log(1.02),
  weakenAnalyze:()=>.05,hackAnalyzeSecurity:n=>n*.002,growthAnalyzeSecurity:n=>n*.004,
  ps:h=>[...jobs.entries()].filter(([,j])=>j.host===h).map(([pid,j])=>({filename:j.f,pid,threads:j.n})),
  kill:id=>jobs.delete(id),
  exec:(f,host,n,target,deadline,batch,mode)=>{
   if(injectFailure&&!failedExec&&now>1030000&&fn(f)===1){failedExec=true;return 0;}
   if(ns.getServerUsedRam(host)+n*(fn(f)===0?1.7:1.75)>servers[host].maxRam+1e-8)return 0;
   const i=fn(f),id=++pid;const end=deadline||now+time(i);assert(end>=now+time(i)-100);jobs.set(id,{f,host,n,target,deadline,i,end});return id;
  },
  ls:()=>[],getMoneySources:()=>({sinceInstall:{hacking:actual,stock:0,hacknet:0}}),
  formulas:{hacking:{hackPercent:()=>.02,hackChance:()=>1,weakenTime:()=>20000,hackExp:()=>1,weakenEffect:()=>.05,growThreads:(s,p,m)=>Math.ceil(Math.log(m/Math.max(1,s.moneyAvailable))/Math.log(1.02)),growAmount:(s,p,n)=>s.moneyAvailable*1.02**n}}
 };
 try{await main(ns);}catch(e){assert.equal(e.message,'END');}finally{Date.now=original;}
 const good=reports.filter(r=>r.pipeline),last=good.at(-1);
 assert(good.length>50,JSON.stringify(reports.slice(-3)));
 assert(good.some(r=>r.pipeline.targets.filter(t=>t.batches>0).length>=(fill===true?1:2)),'expected target concurrency');
 if(fill){assert(good.some(r=>r.pipeline.workerRam/r.pipeline.capacity>.90&&r.pipeline.xpRam>0),'expected >90% RAM use with filler');assert(last.pipeline.xpCompleted>0,'expected completed XP actions');if(fill===true){assert(good.every(r=>r.pipeline.targets.every(t=>t.host==='alpha')),'manual target preserved');assert(last.pipeline.xpPreempted>0,'money workers should reclaim XP RAM');}else {assert(good.some(r=>r.pipeline.prepCount>=3),'parallel additional prep');assert(good.some(r=>r.pipeline.prepCount>0&&r.pipeline.xpRam>0),'XP during prep');assert(good.some(r=>r.pipeline.selected>=4),'utilization expands target selection');}assert(good.every(r=>r.pipeline.workerRam<=r.pipeline.capacity+1e-6),'RAM cap');}
 assert(last.pipeline.actualMoney>0,'expected measured income');
 assert(last.pipeline.targets.some(t=>t.completed>3),'expected completed recurring batches');
 assert(good.every(r=>r.pipeline.processes<=r.pipeline.ceiling),'process cap');
 assert(good.some(r=>r.pipeline.queuedBatches>0&&r.pipeline.settlingBatches>0),'expected overlapping stages');
 if(injectFailure){assert(last.pipeline.resyncs>0);assert(last.pipeline.failedLaunches>0);assert(last.pipeline.targets.every(t=>t.completed>3),'failed target should resume');}
 else assert.equal(last.pipeline.resyncs,0);
 console.log('Simulation',fill?'XP filler':'money-only',useFormula?'Formulas':'standard',injectFailure?'with failures':'normal', 'reports',good.length,'actual',last.pipeline.actualMoney,'completed',last.pipeline.targets.map(t=>t.completed),'XP preemptions',last.pipeline.xpPreempted,'XP threads completed',last.pipeline.xpCompleted,'peak utilization',Math.max(...good.map(r=>r.pipeline.workerRam/r.pipeline.capacity)).toFixed(3),'resyncs',last.pipeline.resyncs,'launch failures',last.pipeline.failedLaunches);
}
await simulate(false,false);await simulate(true,false);await simulate(true,true);await simulate(true,false,true);await simulate(true,false,'warmup');
for (const [letter,action,kind] of [['h','hack',0],['g','grow',1],['w','weaken',2]]){
 const {main:worker}=await import(pathToFileURL(join(tmp,'nexus-'+letter+'.js')));
 const events=[];let attempts=0;
 const ns={args:['alpha',0,1,'immediate',7,250],pid:9,[action]:async()=>123,port:{tryWrite:(id,event)=>{assert.equal(id,7);if(++attempts===1)return false;events.push(JSON.parse(event));return true;}},sleep:async()=>{}};
 await worker(ns);assert.equal(events.length,1);assert.equal(events[0].i,kind);assert.equal(events[0].pid,9);assert.equal(events[0].amount,123);
}
console.log('PASS: all three workers use current ns.port.tryWrite API, including retry');

console.log('PASS: placement, spacing, auto scaling, source rates, ROI, continuous multi-target scheduling, recovery, rollback');

{
const {main}=await import(pathToFileURL(join(tmp,'installer.mjs')));
const previous=JSON.stringify({enabled:true,paused:false,stock:true,cloud:true,steal:25,reserve:0,formulas:true,favorPlans:{BitRunners:{finalRep:1000000,rate:51.9}}});
const files=new Map([['nexus-settings.txt',previous],['my-script.js','custom'],['nexus-v2-settings-backup.txt','older backup'],['nexus-status.txt','stale']]);
const hosts={home:[{filename:'nexus-supervisor.js',pid:1},{filename:'nexus-batch.js',pid:2},{filename:'my-script.js',pid:3}],cloud:[{filename:'nexus-h.js',pid:4},{filename:'other.js',pid:5}]};
const killed=[];
const ns={pid:99,getHostname:()=> 'home',tprint(){},read:f=>files.get(f)||'',write:async(f,s)=>files.set(f,s),fileExists:(f,h)=>h==='home'?files.has(f):f==='nexus-h.js',rm:(f,h)=>{if(h==='home')files.delete(f);return true},scan:h=>h==='home'?['cloud']:['home'],hasRootAccess:()=>true,ps:h=>hosts[h],kill:id=>killed.push(id)};
await main(ns);
assert.deepEqual(killed,[1,1,2,4]);assert.equal(files.get('nexus-settings.txt'),previous);assert.equal(files.get('my-script.js'),'custom');assert.equal(files.get('nexus-v2-settings-backup.txt'),'older backup');assert([...files].some(([k,v])=>k.startsWith('nexus-settings-backup-')&&v===previous));assert(files.has('nexus-pipeline.js'));assert(files.get('dashboard.js').includes('NEXUS 3.0.2'));assert(!files.has('nexus-status.txt'));console.log('PASS: installer migration, settings/favor preservation, backup, unrelated scripts untouched');

}
}finally{rmSync(tmp,{recursive:true,force:true});}
