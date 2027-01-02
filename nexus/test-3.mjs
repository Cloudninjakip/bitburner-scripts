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
const {placements,chooseTargets,nextDeadline,processLimit,rolling,expandTargets,budgetPool,xpFillBudget,warmStartTargets}=await import(pathToFileURL(join(tmp,'nexus-pipeline.js')));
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
// 3.1.16: approximate first-income estimates for the reported 16 TB BN4 trial.
const warm=warmStartTargets([
 {host:'the-hub',score:87.72,batchRam:7553.9,firstIncomeMs:800000},
 {host:'phantasy',score:73.52,batchRam:5461.75,firstIncomeMs:180000},
 {host:'omega-net',score:65,batchRam:6933,firstIncomeMs:510000},
 {host:'max-hardware',score:44.58,batchRam:5615.9,firstIncomeMs:85000},
 {host:'silver-helix',score:59.64,batchRam:6663.5,firstIncomeMs:480000},
 {host:'invalid',score:1000,batchRam:Infinity,firstIncomeMs:1}
]);
assert.equal(warm[0].host,'max-hardware');assert.equal(warm.length,3);assert(!warm.some(r=>r.host==='invalid'));assert(warm.findIndex(r=>r.host==='phantasy')>0);
console.log('PASS: BN4 focused warm-up selects quick revenue targets instead of dispersing preparation');
const {engineInterval}=await import(pathToFileURL(join(tmp,'nexus-diagnostics.js')));
assert.equal(engineInterval({name:'cash-bridge',pid:1},{name:'cash-bridge',pid:1}),'cash-bridge');
assert.equal(engineInterval({name:'cash-bridge',pid:1},{name:'batch',pid:2}),'transition');
assert.equal(engineInterval({name:'batch',pid:1},{name:'batch',pid:2}),'transition');
assert.equal(engineInterval(null,{name:'batch',pid:2}),'unknown');


assert.equal(rolling([{time:0,h:0},{time:1000,h:50},{time:2000,h:200}],2000,1000,'h').rate,150);
const cc={enabled:true,cloud:true,hacking:true};
assert(!cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:2}},2000).ok);
assert(!cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:900,processes:99,limit:100,ramPressure:1}},2000).ok);
assert(cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:950,processes:50,limit:100,ramPressure:.5,expected:1000}},2000).ok);
assert(!cloudDecision(cc,{time:1000,pipeline:{capacity:1000,workerRam:950,productiveRam:50,xpRam:900,processes:50,limit:100,ramPressure:1,expected:1000}},2000).ok);
async function simulate(useFormula,injectFailure,fill=false){
 const original=Date.now;let now=1000000,pid=50,actual=0,missing=false,failedExec=false;
 Date.now=()=>now;
 const config={root:false,enabled:true,hacking:true,mode:'adaptive',reserve:4,steal:25,formulas:useFormula,stock:false,cloud:false,xpFill:fill,autoUpdate:false};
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

const {startupPlan}=await import(pathToFileURL(join(tmp,'nexus-start-plan.js')));
const costs={boot:10,supervisor:4,dashboard:20,basic:18,batch:23,worker:1.75};
assert.equal(startupPlan(32,32,{mode:'adaptive',reserve:1},costs,true).full,false);
assert.equal(startupPlan(32,32,{mode:'adaptive',reserve:1},costs,true).bootFits,true);
assert.equal(startupPlan(64,64,{mode:'adaptive',reserve:1},costs,true).full,true);
assert.equal(startupPlan(64,64,{mode:'adaptive',reserve:1},{...costs,dashboard:40},true).full,false);
assert.equal(startupPlan(64,64,{mode:'adaptive',reserve:1},{...costs,dashboard:40},false).full,true);
const {main:launcher}=await import(pathToFileURL(join(tmp,'start.js')));
for(const [max,expected] of [[32,'nexus-boot.js'],[128,'nexus-supervisor.js']]){
 const ram={'start.js':4,'nexus-boot.js':10,'nexus-supervisor.js':4,'dashboard.js':20,'nexus-core.js':18,'nexus-batch.js':23,'nexus-h.js':1.7,'nexus-g.js':1.75,'nexus-w.js':1.75};
 let spawned='';
 const ns={args:[],write:async()=>{},getHostname:()=> 'home',getScriptName:()=> 'start.js',read:()=>JSON.stringify({enabled:true,paused:false,reserve:1,mode:'adaptive'}),ps:()=>[],getScriptRam:f=>ram[f]||0,getServerMaxRam:()=>max,getServerUsedRam:()=>4,tprint(){},spawn:(f,opts,mode)=>{spawned=f;assert.equal(opts.spawnDelay,0);assert.equal(mode,'auto-ui');throw Error('SPAWN');}};
 try{await launcher(ns);}catch(e){assert.equal(e.message,'SPAWN');}assert.equal(spawned,expected);
}
console.log('PASS: launcher picks bootstrap at 32 GB and full controller when it fits');
const {cashAction,efficientCashActions,preparationCaps,priorityCashPlan,priorityCashCaps,sustainableCashPlan,sustainableAction,sustainableWave,placeCashWave,recoveryCashPlan}=await import(pathToFileURL(join(tmp,'nexus-boot-plan.js')));
const early={m:1e6,money:40000,diff:2,wt:10000,ht:2500,gt:8000,pct:.01,chance:.8,growDouble:30,weakenPerThread:.05};
assert.equal(cashAction(early,[8,8,8],.25,false).i,0,'harvest low but real cash first');
assert.equal(cashAction({...early,chance:.2,diff:15},[8,8,8],.25,true).i,2,'weaken only if necessary');
assert.equal(cashAction({...early,money:0},[8,8,8],.25,true).i,1,'grow empty target');
const poor={m:1e7,money:400000,diff:2,wt:400000,ht:100000,gt:320000,pct:.001,chance:.6,growDouble:3190,weakenPerThread:.05};
const quick={m:196875,money:47700,diff:1,wt:34680,ht:8670,gt:27744,pct:.001025,chance:.95,growDouble:5.3,weakenPerThread:.05};
const effCosts=[1.7,1.75,1.75];
assert(!efficientCashActions(poor,[58,58,58],.25,effCosts,true).some(p=>p.i===1),'avoid ineffective tiny grow');
assert(efficientCashActions(quick,[58,58,58],.25,effCosts,true).some(p=>p.i===1&&p.added>1000),'retain useful replenishment');
assert(efficientCashActions(quick,[58,58,58],.25,effCosts,true)[0].score>efficientCashActions(poor,[58,58,58],.25,effCosts,true)[0].score,'favor better RAM-time return');
const depleted={m:196875,money:398.48,diff:9.672,wt:27588,ht:6897,gt:22071,pct:.0009258,chance:1,growDouble:6.618,weakenPerThread:.05};
const remainingCaps=preparationCaps([300,300,300],effCosts,1172.5,81*1.75);
assert(remainingCaps[1]>=100,'two slow preparation tasks leave room for quick recovery');
const recovery=efficientCashActions(depleted,remainingCaps,.25,effCosts,true);
assert(!recovery.some(p=>p.i===0),'do not hack nearly empty n00dles for pennies');
assert(recovery.some(p=>p.i===1&&p.added>100000),'refill fast-growing n00dles');
assert.equal(preparationCaps([100,100,100],effCosts,1000,500)[1],0,'respect preparation RAM cap');
const healthy={h:'n00dles',m:196875,money:183369.55,diff:4.34,wt:24865,ht:6216,gt:19892,pct:.000981,chance:1,growDouble:5.317,weakenPerThread:.05};
const slow={h:'zer0',m:21093750,money:136858.66,diff:10.56,wt:192820,ht:48205,gt:154255,pct:.0006225,chance:.859,growDouble:862.9,weakenPerThread:.05};
const priority=priorityCashPlan([healthy,slow],1301.3,.25,effCosts,new Set());
assert.equal(priority.host,'n00dles');assert(priority.ram>400);
assert.equal(priorityCashCaps([199,193,193],effCosts,priority,'zer0',.89,5.1,338.3)[0],0,'protect capacity from a slow low-return hack');
assert.deepEqual(priorityCashCaps([199,193,193],effCosts,priority,'n00dles',17,5.1,338.3),[199,193,193],'priority target may use reserved RAM');
assert.deepEqual(priorityCashCaps([199,193,193],effCosts,priority,'other',priority.score,5.1,338.3),[199,193,193],'similarly good target can compete');
assert(priorityCashCaps([300,290,290],effCosts,priority,'zer0',.89,5.1,510)[0]>0,'allow slow work with surplus capacity');
const tired={...healthy,money:184101.25,diff:15.185,ht:6138,gt:19641,wt:24551,pct:.00086867,growDouble:10.03};
const richSlow={h:'crush-fitness',m:114633177,money:30117658,diff:.206,ht:94741,gt:303173,wt:378966,pct:.00014367,chance:.5644,growDouble:782.88,weakenPerThread:.05};
const lane=sustainableCashPlan([tired,richSlow],1280.6,.25,effCosts);
assert.equal(lane.host,'n00dles');assert.equal(lane.action,2);assert(lane.n>=280,'repair security rather than repeatedly using 12 threads');
assert.equal(sustainableAction(lane,[7,12,12]),null,'wait for sufficient RAM rather than tiny prep');
assert(sustainableAction(lane,[300,300,300]).n>=280);
assert.equal(priorityCashCaps([300,300,300],effCosts,lane,'crush-fitness',100,0,450)[0],0,'even similar-scoring slow jobs respect renewable lane');
const recovered=sustainableCashPlan([{...tired,diff:.1,money:100000}],1280.6,.25,effCosts);
assert.equal(recovered.action,1);assert(recovered.ram>400,'keep future hack RAM protected during grow');
const harvest=sustainableCashPlan([{...tired,diff:.1}],1280.6,.25,effCosts);
assert.equal(harvest.action,0);assert.equal(sustainableAction(harvest,[7,12,12]),null);assert(sustainableAction(harvest,[300,300,300]).n>250);
const waveTarget={...tired,money:191750.23,diff:.012,ht:5566,gt:17810,wt:22262,pct:.00102593,growDouble:5.317};
const wavePlan=sustainableCashPlan([waveTarget],1299.9,.25,effCosts);
const wave=sustainableWave(waveTarget,wavePlan,effCosts,1299.9*.46);
assert(wave&&wave.threads[0]>=200&&wave.threads[1]>0&&wave.threads[2]>0);
assert(wave.threads[2]*.05>=waveTarget.diff+wave.threads[0]*.002+wave.threads[1]*.004);
assert(wave.ram<500);
const place=placeCashWave([{h:'a',free:256},{h:'b',free:256}],effCosts,wave.threads);
assert(place&&place.reduce((n,q)=>n+q.n,0)===wave.threads.reduce((a,b)=>a+b,0));
assert.equal(placeCashWave([{h:'a',free:100}],effCosts,wave.threads),null);
assert.equal(sustainableWave({...waveTarget,chance:.5},wavePlan,effCosts,600),null);
assert.equal(sustainableWave({...waveTarget,money:1000},wavePlan,effCosts,600),null);
const drained={h:'harakiri-sushi',m:11250000,money:3150.51,diff:0,ht:8482,gt:27144,wt:33930,pct:.000909,chance:1,growDouble:390.93,weakenPerThread:.05};
const drained2={...drained,h:'foodnstuff',m:5625000,money:1413,diff:0,ht:4305,gt:13776,wt:17220,pct:.001026,growDouble:3127.42};
const renew=recoveryCashPlan([waveTarget,drained,drained2],3835.5,.25,effCosts,'n00dles');
assert.equal(renew.host,'harakiri-sushi');assert.equal(renew.action,1);assert(renew.ram<=3835.5*.22&&renew.n>=400);
assert.equal(recoveryCashPlan([drained],1500,.25,effCosts),null);
assert.equal(recoveryCashPlan([{...drained,money:drained.m}],3835.5,.25,effCosts),null);
assert.equal(recoveryCashPlan([{...drained,diff:2}],3835.5,.25,effCosts).action,2);
assert.equal(recoveryCashPlan([{...drained,chance:.5}],3835.5,.25,effCosts),null);
assert.equal(recoveryCashPlan([{...drained,wt:70000,gt:56000,ht:17500}],3835.5,.25,effCosts),null);
const restored={...drained,money:drained.m};
const restoredPlan=sustainableCashPlan([restored],3835.5,.25,effCosts);
const restoredWave=sustainableWave(restored,restoredPlan,effCosts,3835.5*.46);
assert(restoredWave&&restoredWave.ram>restoredPlan.ram*1.15&&restoredWave.ram<=3835.5*.46);

console.log('PASS: report regression: cheap concurrent HGW wave fits and covers growth/security');
console.log('PASS: report regression: sustainable lane restores security and prevents fragmented hacks');
console.log('PASS: report regression: reserve reclaimable capacity for high-return n00dles');
console.log('PASS: report regression: depleted servers recover despite other slow prep tasks');
console.log('PASS: cash-first decisions and necessary prep, measured RAM-time ranking');
const {main:boot}=await import(pathToFileURL(join(tmp,'nexus-boot.js')));
async function simulateBoot(promote,saving=false,supervised=false,uiReservation=0){
 const original=Date.now;let now=1000000,pid=10,money=1000,homeRam=supervised?256:32,spawned=false,uiStarted=false,peak=0,optionalRuns=0;
 Date.now=()=>now;
 const c={root:true,enabled:true,paused:false,hacking:true,target:'auto',mode:'adaptive',reserve:1,cash:0,steal:25,hacknet:true,xpFill:true,bootSaveCash:saving,bootAutoEssentials:false,autoUpdate:false};
 const names=['home','n00dles','foodnstuff','sigma-cosmetics','joesguns','iron-gym'];
 const root=new Set(['home']),files=new Set(['NUKE.exe']),jobs=new Map(),reports=[];
 const servers=Object.fromEntries(names.map((h,i)=>[h,{max:i===0?0:i*1e6,money:i===0?0:i*10000,sec:i===0?1:2,ram:i===0?32:i===1?4:8}]));
 const scost=f=>f==='nexus-boot.js'?10:f==='nexus-lite-ui.js'?2:f==='nexus-supervisor.js'?4:f==='dashboard.js'?20:f==='nexus-batch.js'?23:f==='nexus-core.js'?18:f==='nexus-ui.js'?2:f==='nexus-hacknet.js'?5:f.includes('-h.js')?1.7:1.75;
 const used=h=>(h==='home'?10+(uiStarted?2:0):0)+[...jobs.values()].filter(j=>j.host===h).reduce((n,j)=>n+j.threads*scost(j.filename),0);
 const ns={
  pid:1,args:supervised?['supervised','no-ui']:[],getHostname:()=> 'home',disableLog(){},print(){},tprint(){},getResetInfo:()=>({currentNode:1,ownedSF:new Map()}),
  getScriptRam:scost,getServerMaxRam:h=>h==='home'?homeRam:servers[h].ram,getServerUsedRam:used,
  getServerMaxMoney:h=>servers[h].max,getServerMoneyAvailable:h=>h==='home'?money:servers[h].money,
  getServerSecurityLevel:h=>servers[h].sec,getServerMinSecurityLevel:()=>1,getServerRequiredHackingLevel:()=>1,getHackingLevel:()=>10,
  getWeakenTime:h=>2000+names.indexOf(h)*500,getHackTime:h=>500+names.indexOf(h)*125,getGrowTime:h=>1600+names.indexOf(h)*400,hackAnalyze:()=>.02,hackAnalyzeChance:()=>.9,growthAnalyze:(h,m)=>Math.log(m)/Math.log(1.5),weakenAnalyze:()=>.05,
  scan:h=>h==='home'?names.slice(1):['home'],hasRootAccess:h=>root.has(h),nuke:h=>root.add(h),getServerNumPortsRequired:()=>0,
  fileExists:(f,h)=>files.has(f)||f.startsWith('nexus-'),scp:async()=>true,
  ps:h=>[...(h==='home'?[{filename:'nexus-boot.js',pid:1,threads:1,args:[]},...(uiStarted?[{filename:'nexus-lite-ui.js',pid:2,threads:1,args:[]}]:[])]:[]),...[...jobs.entries()].filter(([,j])=>j.host===h).map(([p,j])=>({...j,pid:p}))],
  kill:id=>{if(id===2){uiStarted=false;return true;}return jobs.delete(id);},
  exec:(filename,host,threads,...args)=>{
   if(used(host)+threads*scost(filename)>ns.getServerMaxRam(host)+1e-8)return 0;
   if(filename==='nexus-lite-ui.js'){uiStarted=true;return 2;}
   if(filename==='nexus-hacknet.js')optionalRuns++;
   const id=++pid;jobs.set(id,{filename,host,threads,args,end:now+(filename==='nexus-hacknet.js'?500:2000)});return id;
  },
  spawn:(f,opts,mode)=>{assert.equal(f,'nexus-supervisor.js');assert.equal(mode,'auto-ui');assert.equal(jobs.size,0,'boot workers stopped before transition');spawned=true;throw Error('SPAWN');},
  read:f=>f==='nexus-settings.txt'?JSON.stringify(c):f==='nexus-ui-reserve.txt'?String(uiReservation):'',write:async(f,data)=>{if(f==='nexus-status.txt')reports.push(JSON.parse(data));},
  sleep:async ms=>{
   now+=ms;for(const [id,j] of jobs){if(j.end>now)continue;const s=servers[j.args[0]];
    if(j.filename==='nexus-boot-h.js'){const amount=s.money*Math.min(.9,j.threads*.02);s.money-=amount;money+=amount;s.sec+=j.threads*.002;}
    else if(j.filename==='nexus-boot-w.js')s.sec=Math.max(1,s.sec-j.threads*.05);
    else if(j.filename==='nexus-boot-g.js'){s.money=Math.min(s.max,(s.money+j.threads)*1.5**j.threads);s.sec+=j.threads*.004;}
    jobs.delete(id);
   }
   peak=Math.max(peak,used('home'));assert(used('home')<=homeRam+1e-6);
   if(promote&&now>1050000)homeRam=128;
   if(spawned||now>1100000)throw Error('END');
  }
 };
 try{await boot(ns);}catch(e){assert.equal(e.message,'END');}finally{Date.now=original;}
 assert(reports.length>=20);assert(reports.some(r=>r.threads>0));assert(reports.some(r=>r.rooted===names.length));if(!supervised)assert(reports.some(r=>r.bootstrapInfo.ui));assert(money>1000,'bootstrap earns money');assert(uiReservation||saving&&!supervised?optionalRuns===0:optionalRuns>0,'cash saving or dashboard reservation defers spending');if(uiReservation){assert(peak<=homeRam-uiReservation-c.reserve+1e-6);assert(reports.some(r=>r.bootstrapInfo.uiNeed===uiReservation));}assert(reports.some(r=>r.time<=(supervised?1015000:1005000)&&r.money>1000),'earn cash promptly');assert.equal(spawned,promote);
 console.log(supervised?'PASS: supervised cash bridge':'PASS: 32 GB bootstrap',promote?'automatic handoff after RAM upgrade':'continued earnings', 'money',Math.round(money),'peak HOME RAM',peak.toFixed(2));
}
await simulateBoot(false);await simulateBoot(true);await simulateBoot(false,true);await simulateBoot(false,true,true);await simulateBoot(false,false,true,8.45);


console.log('PASS: placement, spacing, auto scaling, source rates, ROI, continuous multi-target scheduling, recovery, rollback');

{
const {main}=await import(pathToFileURL(join(tmp,'installer.mjs')));
const previous=JSON.stringify({enabled:true,paused:false,stock:true,cloud:true,steal:25,reserve:0,formulas:true,favorPlans:{BitRunners:{finalRep:1000000,rate:51.9}}});
const files=new Map([['nexus-settings.txt',previous],['my-script.js','custom'],['nexus-v2-settings-backup.txt','older backup'],['nexus-status.txt','stale']]);
const hosts={home:[{filename:'nexus-supervisor.js',pid:1},{filename:'nexus-batch.js',pid:2},{filename:'my-script.js',pid:3}],cloud:[{filename:'nexus-h.js',pid:4},{filename:'other.js',pid:5}]};
const killed=[];
const ns={pid:99,getHostname:()=> 'home',tprint(){},read:f=>files.get(f)||'',write:async(f,s)=>files.set(f,s),fileExists:(f,h)=>h==='home'?files.has(f):f==='nexus-h.js',rm:(f,h)=>{if(h==='home')files.delete(f);return true},scan:h=>h==='home'?['cloud']:['home'],hasRootAccess:()=>true,ps:h=>hosts[h],kill:id=>killed.push(id)};
await main(ns);
assert.deepEqual(killed,[1,1,2,4]);assert.equal(files.get('nexus-settings.txt'),previous);assert.equal(files.get('my-script.js'),'custom');assert.equal(files.get('nexus-v2-settings-backup.txt'),'older backup');assert([...files].some(([k,v])=>k.startsWith('nexus-settings-backup-')&&v===previous));assert(files.has('nexus-pipeline.js'));assert(files.get('dashboard.js').includes('NEXUS 3.1.17'));assert(!files.has('nexus-status.txt'));console.log('PASS: installer migration, settings/favor preservation, backup, unrelated scripts untouched');
// Tail UI must disable auto logging before displaying controls or entering sleep.
const {main:lite}=await import(pathToFileURL(join(tmp,'nexus-lite-ui.js')));
const oldReact=globalThis.React;globalThis.React={createElement:()=>({})};
let logging=true,rendered=false;
try{
 await lite({getResetInfo:()=>({currentNode:1,ownedSF:new Map(),lastNodeReset:1,lastAugReset:1}),args:['tail'],disableLog:x=>{assert.equal(x,'ALL');logging=false;},read:()=>'',write:async()=>{},printRaw:()=>{assert.equal(logging,false);rendered=true;},ui:{openTail:()=>{}},sleep:async()=>{assert(rendered&&!logging);throw Error('END');}});
}catch(e){assert.equal(e.message,'END');}finally{globalThis.React=oldReact;}
assert(rendered);
const hotfixSrc=readFileSync(new URL('./lite-ui-fix.js',import.meta.url),'utf8');
writeFileSync(join(tmp,'lite-ui-fix.mjs'),hotfixSrc);
const {main:hotfix}=await import(pathToFileURL(join(tmp,'lite-ui-fix.mjs')));
const stopped=[];let patched='';
await hotfix({getHostname:()=> 'home',ps:()=>[{filename:'nexus-lite-ui.js',pid:1},{filename:'nexus-boot.js',pid:2},{filename:'nexus-boot-h.js',pid:3}],kill:id=>stopped.push(id),write:async(f,src)=>{assert.equal(f,'nexus-lite-ui.js');patched=src;},tprint:()=>{}});
assert.deepEqual(stopped,[1]);assert(patched.includes("ns.disableLog('ALL')"));
console.log('PASS: tail logging disabled before render and hotfix stops only Lite UI');


}

// 3.0.8 economy, staged engine, update validation, restart.
{
 const {economy,bootPolicy,homeProgress,newerVersion,updateDue}=await import(pathToFileURL(join(tmp,'nexus-economy.js')));
 const {stagedStartupPlan}=await import(pathToFileURL(join(tmp,'nexus-start-plan.js')));
 const bn4=economy({currentNode:4,ownedSF:new Map()});
 assert.equal(bn4.HacknetNodeMoney,.05);assert.equal(bn4.ServerMaxMoney,.1125);
 const bn12=economy({currentNode:12,ownedSF:new Map([[12,4]])});
 assert(Math.abs(bn12.HomeComputerRamCost-1.02**5)<1e-9);
 const raw={mode:'adaptive',bootSaveCash:true,homeBudget:50,homeTarget:256,cash:1e6,stock:true,cloud:true,hacknet:true};
 const boot=bootPolicy(raw,{singularity:true},bn4,true);
 assert.equal(boot.homeBudget,100);assert(boot.homeUpgrade&&boot.programs&&boot.contracts);assert(!boot.hacknet&&!boot.cloud&&!boot.stock);assert.equal(boot.programMode,'create-only');assert.equal(raw.homeBudget,50);
 const after=bootPolicy({...raw,programMode:'purchase-first'},{singularity:true,homeCap:1024},bn4,true,256);
 assert.equal(after.bootSaveCash,false);assert.equal(after.homeBudget,50);assert(after.cloud&&after.stock&&after.hacknet);assert.equal(after.programMode,'purchase-first');assert.equal(raw.bootSaveCash,true);
 assert(bootPolicy({...raw,homeTarget:512},{singularity:true},bn4,true,256).bootSaveCash);
 assert(!bootPolicy({...raw,homeTarget:1024},{singularity:true,homeCap:128},bn4,true,128).bootSaveCash);
 const {runtimeSettings,homeSaving}=await import(pathToFileURL(join(tmp,'nexus-common.js')));
 const mockGoal={args:[],read:()=> 'staged',getServerMaxRam:()=>256};
 const accessGoal={singularity:true,homeCap:1024,profile:bn4};
 assert(!homeSaving(mockGoal,raw,accessGoal));assert(runtimeSettings(mockGoal,raw,accessGoal).stock);
 assert(homeSaving(mockGoal,{...raw,homeTarget:512},accessGoal));
 const hp=homeProgress(64,boot,4847597,bn4,null,21637);
 assert(Math.abs(hp.cost-31861958.97)<1);assert(hp.eta>1200&&hp.eta<1400);
 const bn8=economy({currentNode:8,ownedSF:new Map()});assert.equal(bootPolicy(raw,{singularity:false},bn8,true).mode,'xp');assert(bootPolicy(raw,{singularity:false},bn8,true).stock);
 const sc={supervisor:4,dashboard:50,batch:35,basic:22,worker:1.75,boot:13,lite:3};
 const plan=stagedStartupPlan(64,64,{mode:'adaptive',reserve:1},sc,true);
 assert(plan.full&&plan.ui==='lite'&&plan.dashboardRequired>64);
 assert.equal(stagedStartupPlan(32,32,{mode:'adaptive',reserve:1},sc,true).full,false);
 assert(newerVersion('3.1.18'));assert(!newerVersion('3.1.17'));assert(!newerVersion('3.0.5'));assert(!newerVersion('bad'));assert(!updateDue({autoUpdate:false},0,999999));
 const {main:check}=await import(pathToFileURL(join(tmp,'nexus-update-check.js')));
 for(const [remote,valid,wantSpawn,supervised=false] of [['3.1.17',true,false],['3.1.18',false,false],['3.1.18',true,true],['3.1.18',true,true,true]]){
  const data=new Map();let spawned=false,downloads=0;
  const mock={args:['now'],getHostname:()=> 'home',disableLog(){},read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),tprint(){},
   wget:async(url,dest)=>{downloads++;data.set(dest,dest.includes('version')?remote:valid?'/** NEXUS 3.1.18 — full installer and settings-preserving update. */ export async function main(ns){} Settings preserved.':'bad code');return true;},
   ps:()=>supervised?[{filename:'nexus-supervisor.js',args:['auto-ui']},{filename:'nexus-boot.js',args:['supervised','no-ui']}]:[{filename:'nexus-boot.js',args:['no-ui']}],getServerMaxRam:()=>64,getServerUsedRam:()=>44,getScriptRam:()=>5,getScriptName:()=> 'nexus-update-check.js',
   spawn:(f,opt,...args)=>{assert.equal(f,'nexus-auto-install.js');assert.deepEqual(args,supervised?['restart','preserve-ui']:['restart','preserve-ui','no-ui']);spawned=true;}};
  await check(mock);assert.equal(spawned,wantSpawn);assert.equal(downloads,remote==='3.1.17'?1:2);
 }
 const {main:install}=await import(pathToFileURL(join(tmp,'installer.mjs')));
 const data=new Map([['nexus-settings.txt','{"enabled":true,"paused":true}']]);let restartArgs;
 await install({pid:9,args:['restart'],getHostname:()=> 'home',tprint(){},read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),fileExists:f=>data.has(f),rm:f=>data.delete(f),scan:()=>[],hasRootAccess:()=>true,ps:()=>[],kill(){},spawn:(f,o,...a)=>{assert.equal(f,'start.js');restartArgs=a;}});
 assert.deepEqual(restartArgs,['keep-state']);assert.equal(data.get('nexus-settings.txt'),'{"enabled":true,"paused":true}');assert.equal(data.get('nexus-ui-mode.txt'),'tail');
 console.log('PASS: BN4/BN8/BN12 policy, HOME reserve and ETA, staged full engine, safe update validation, restart preserving pause/settings');
}

// 3.1.17: do not create or buy optional convenience programs.
{
 const {programCatalog,programQueue,programPurchases,programTask}=await import(pathToFileURL(join(tmp,'nexus-common.js')));
 const skipped=['DeepscanV1.exe','DeepscanV2.exe','ServerProfiler.exe','AutoLink.exe'];
 const progression=['NUKE.exe','BruteSSH.exe','FTPCrack.exe','relaySMTP.exe','HTTPWorm.exe','SQLInject.exe','Formulas.exe'];
 assert.deepEqual(programCatalog.map(p=>p[0]),[...progression,'b1t_flum3.exe']);
 const owned=new Set(progression);
 const ns={getPlayer:()=>({skills:{hacking:2000,intelligence:0}}),ls:()=>[],getResetInfo:()=>({ownedAugs:new Map(),lastNodeReset:1,lastAugReset:2}),fileExists:f=>owned.has(f),getServerMoneyAvailable:()=>1e12,hasTorRouter:()=>true,read:()=>''};
 const c={programs:true,programTor:true};
 for(const programMode of ['create-only','purchase-first','buy-only']){
  const settings={...c,programMode};
  const list=programQueue(ns,{singularity:true,bitverse:false},settings);
  assert(!list.some(p=>skipped.includes(p.name)));assert(list.every(p=>p.done));
  assert.deepEqual(programPurchases(list,1e12,true),[]);
  assert.equal(programTask(ns,settings,{singularity:true,bitverse:false}),'');
 }
 owned.delete('Formulas.exe');owned.delete('BruteSSH.exe');
 const list=programQueue(ns,{singularity:true,bitverse:true},c);
 assert(list.some(p=>p.name==='b1t_flum3.exe'&&p.ready));
 assert.deepEqual(programPurchases(list,1e12,true).map(p=>p.name),['BruteSSH.exe','Formulas.exe']);
 assert.equal(programTask(ns,c,{singularity:true,bitverse:false}),'nexus-program-buy.js');
 console.log('PASS: progression-only program queue, buy/creation filters, BitVerse preserved');
}

// 3.0.8 regression: loading a module is insufficient; actually execute its main.
{
 const {main:program}=await import(pathToFileURL(join(tmp,'nexus-programs.js')));
 for(const [node,paused,initial,expected] of [[4,false,null,'Creating BruteSSH.exe'],[4,false,{type:'FACTION'},'Waiting: player busy with FACTION'],[4,true,null,'Disabled'],[1,false,null,'Locked: BitNode 4 or Source-File 4 required']]){
  const data=new Map([['nexus-settings.txt',JSON.stringify({enabled:true,paused,programs:false})],['nexus-startup.txt','staged']]);
  let work=initial,starts=0;
  const ns={args:['bootstrap'],read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),
   getResetInfo:()=>({currentNode:node,ownedSF:new Map(),ownedAugs:new Map(),lastAugReset:1,lastNodeReset:1}),
   getPlayer:()=>({skills:{hacking:100,intelligence:0}}),ls:()=>[],fileExists:f=>f==='NUKE.exe',
   singularity:{getCurrentWork:()=>work,isFocused:()=>false,createProgram:(name,focus)=>{assert.equal(name,'BruteSSH.exe');starts++;work={type:'CREATE_PROGRAM',programName:name,cyclesWorked:0};return true;}}};
  await program(ns);
  assert.equal(JSON.parse(data.get('nexus-program-status.txt')).state,expected);
  assert.equal(starts,node===4&&!paused&&!initial?1:0);
 }
 // Every consumer of runtimeSettings must import the actual exported binding.
 for(const [name,src] of Object.entries(files)){
  if(name!=='nexus-common.js'&&/\bruntimeSettings\s*\(/.test(src)){
   assert(/import\s*\{[^}]*\bruntimeSettings\b[^}]*\}\s*from\s*['"]nexus-common\.js['"]/.test(src),name+' must import runtimeSettings');
  }
  // Link each embedded module to catch missing exported bindings, not just syntax errors.
  await import(pathToFileURL(join(tmp,name)));
 }
 console.log('PASS: actual program main in BN4 (creation/busy/paused/locked), runtimeSettings imports and all module links');
}

// 3.0.8 manual update request: no toggle changes, queue while RAM is full,
// launch once, even if automatic updates are disabled or the engine is paused.
{
 const {requestUpdate,serviceUpdateRequest,manualUpdateRam,UPDATE_SCRIPT,UPDATE_REQUEST,UPDATE_STATUS}=await import(pathToFileURL(join(tmp,'nexus-update-control.js')));
 let procs=[{filename:'nexus-boot.js',pid:1}],used=31,launches=0;
 const data=new Map([['nexus-settings.txt','{"autoUpdate":false,"paused":true}']]);
 const ns={read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),ps:()=>procs,getScriptRam:()=>3,getServerMaxRam:()=>32,getServerUsedRam:()=>used,run:()=>{throw Error('UI must not launch with controller active');}};
 const launch=()=>{launches++;procs.push({filename:UPDATE_SCRIPT,pid:5});return 5;};
 await requestUpdate(ns);await requestUpdate(ns);assert.equal(data.get(UPDATE_REQUEST),'now');assert.equal(manualUpdateRam(ns),3);
 assert.equal(await serviceUpdateRequest(ns,launch),3);assert.equal(launches,0);assert.match(data.get(UPDATE_STATUS),/3.00 GB needed, 1.00 GB free/);
 used=28;assert.equal(await serviceUpdateRequest(ns,launch),0);assert.equal(launches,1);assert.equal(data.get(UPDATE_REQUEST),'');
 assert.equal(await requestUpdate(ns),'Update check already running');await serviceUpdateRequest(ns,launch);assert.equal(launches,1);
 assert.equal(data.get('nexus-settings.txt'),'{"autoUpdate":false,"paused":true}');
 procs=[];ns.run=(f,n,arg)=>{assert.equal(f,UPDATE_SCRIPT);assert.equal(arg,'now');launches++;return 6;};
 assert.equal(await requestUpdate(ns),'Manual update check started');assert.equal(launches,2);assert.equal(data.get(UPDATE_REQUEST),'');
 for(const f of ['dashboard.js','nexus-lite-ui.js']){assert(files[f].includes('Check for updates now'));assert(files[f].includes('await requestUpdate(ns)'));}
 console.log('PASS: both UI buttons wired, manual update reserves RAM, deduplicates and bypasses automatic toggle/pause, standalone launch');
}

{
 const {main:lite}=await import(pathToFileURL(join(tmp,'nexus-lite-ui.js')));
 const previousReact=globalThis.React;
 globalThis.React={createElement:(type,props,...children)=>typeof type==='function'?type(props||{}):({type,props,children}),useState:value=>[value,()=>{}],useEffect(){}};
 const data=new Map([['nexus-settings.txt','{"autoUpdate":false,"paused":true}']]);
 let clicked=false;
 function visit(node){if(!node||typeof node!=='object')return;if(node.type==='button'&&node.children[0]==='Check for updates now'){node.props.onClick();clicked=true;}for(const c of node.children||[])visit(c);}
 try{
  await lite({getResetInfo:()=>({currentNode:1,ownedSF:new Map(),lastNodeReset:1,lastAugReset:1}),args:['tail'],disableLog(){},read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),printRaw:visit,ui:{openTail(){}},ps:()=>[{filename:'nexus-boot.js',pid:2}],sleep:async()=>{throw Error('END');}});
 }catch(e){assert.equal(e.message,'END');}finally{globalThis.React=previousReact;}
 assert(clicked);assert.equal(data.get('nexus-update-request.txt'),'now');assert.equal(data.get('nexus-settings.txt'),'{"autoUpdate":false,"paused":true}');
 console.log('PASS: actual Lite dashboard render, click and event queue produce a manual update request');
}

// 3.1.0 augmentation and faction progression regressions.
{
 const {queuedAugs,purchasePlan,cityAllowed,buildPlan,NFG}=await import(pathToFileURL(join(tmp,'nexus-aug-plan.js')));
 const {settings}=await import(pathToFileURL(join(tmp,'nexus-common.js')));
 const {augConfigKey,augEpoch,requestInstall,validRequest,augTask,AUG_STATUS,AUG_REQUEST,AUG_ACTION}=await import(pathToFileURL(join(tmp,'nexus-aug-control.js')));
 const {main:scan}=await import(pathToFileURL(join(tmp,'nexus-aug-scan.js')));
 const {main:buy}=await import(pathToFileURL(join(tmp,'nexus-aug-buy.js')));
 const {main:activity}=await import(pathToFileURL(join(tmp,'nexus-aug-activity.js')));
 const {main:install}=await import(pathToFileURL(join(tmp,'nexus-aug-install.js')));
 assert.deepEqual(queuedAugs(['Base',NFG],['Base',NFG,NFG,'New']),[NFG,'New']);
 const f={CyberSec:{name:'CyberSec',rep:100,joined:true,workTypes:['hacking']}};
 const a=[{name:'A',price:10,rep:5,prereqs:[],factions:['CyberSec'],stats:{}},{name:'B',price:100,rep:5,prereqs:['A'],factions:['CyberSec'],stats:{}}];
 assert.deepEqual(purchasePlan(a,f,[],300,1.9).order.map(x=>x.name),['A','B']);
 assert.equal(purchasePlan(a,f,['A'],120,1.9).order[0].name,'B');
 assert(!cityAllowed('Aevum',{augCityFaction:'none'},[]));assert(cityAllowed('Aevum',{augCityFaction:'west'},[]));assert(!cityAllowed('Chongqing',{augCityFaction:'east'},['Aevum']));
 let owned=[],installed=[],factions=['CyberSec'],invites=[],work=null,resetCalls=0,purchases=0,joined=0,rep=100,cash=1000;
 const config={augMode:'semi-automatic',augMinCount:1,augMinMinutes:0,augWaitMinutes:0,augNfg:false,augFavor:false,augReserve:0,cash:0,augBudget:100,augJoin:true,augWork:true,bootSaveCash:false};
 const data=new Map([['nexus-settings.txt',JSON.stringify(config)],['nexus-startup.txt','full']]);
 const ns={args:[],read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),getResetInfo:()=>({currentNode:4,ownedSF:new Map(),ownedAugs:new Map(),lastNodeReset:1,lastAugReset:1}),getPlayer:()=>({factions,skills:{hacking:100,intelligence:0},mults:{faction_rep:1}}),getFavorToDonate:()=>150,getServerMoneyAvailable:()=>cash,fileExists:()=>true,
  singularity:{getOwnedAugmentations:include=>include?[...owned]:[...installed],checkFactionInvitations:()=>invites,getCurrentWork:()=>work,getFactionRep:()=>rep,getFactionFavor:()=>0,getFactionWorkTypes:()=>['hacking'],getAugmentationsFromFaction:()=>['A','B'],getAugmentationPrice:n=>n==='A'?10:100,getAugmentationRepReq:()=>5,getAugmentationPrereq:n=>n==='B'?['A']:[],getAugmentationStats:()=>({hacking:1.1}),purchaseAugmentation:(f,n)=>{owned.push(n);purchases++;return true;},getFactionEnemies:()=>[],joinFaction:n=>{factions.push(n);invites=invites.filter(x=>x!==n);joined++;return true;},workForFaction:(f,t)=>{work={type:'FACTION',factionName:f,factionWorkType:t,cyclesWorked:0};return true;},installAugmentations:s=>{assert.equal(s,'start.js');resetCalls++;return true;}}};
 await scan(ns);let s=JSON.parse(data.get(AUG_STATUS));assert(!s.error,s.error);assert.equal(s.action.type,'buy');assert.equal(s.action.name,'A');await buy(ns);assert.equal(purchases,1);
 await scan(ns);s=JSON.parse(data.get(AUG_STATUS));assert.equal(s.action.name,'B');await buy(ns);assert.equal(purchases,2);
 await scan(ns);s=JSON.parse(data.get(AUG_STATUS));assert(s.plan.ready);assert.notEqual(s.action?.type,'install','semi never installs without consent');await install(ns);assert.equal(resetCalls,0);
 let c=settings(ns);assert.equal(await requestInstall(ns,c,s),'Installation authorized for the displayed queue (expires in 5 min)');
 await scan(ns);s=JSON.parse(data.get(AUG_STATUS));assert.equal(s.action.type,'install');assert(validRequest(JSON.parse(data.get(AUG_REQUEST)),augEpoch(ns),owned));await install(ns);assert.equal(resetCalls,1);assert.equal(data.get(AUG_REQUEST),'');
 // Changed queue invalidates the prior authorization even if the action was planned.
 await scan(ns);s=JSON.parse(data.get(AUG_STATUS));await requestInstall(ns,c,s);await scan(ns);owned.push('Different');await install(ns);assert.equal(resetCalls,1);
 owned=['A','B'];invites=['NiteSec','Aevum'];await scan(ns);s=JSON.parse(data.get(AUG_STATUS));assert.equal(s.action.type,'join');assert.equal(s.action.faction,'NiteSec');await activity(ns);assert.equal(joined,1);
 // Manual mode is planning-only.
 config.augMode='manual';data.set('nexus-settings.txt',JSON.stringify(config));owned=[];await scan(ns);s=JSON.parse(data.get(AUG_STATUS));assert.equal(s.action,null);await buy(ns);assert.equal(purchases,2);
 // Fully automatic still refuses to reset during user work.
 config.augMode='fully-automatic';data.set('nexus-settings.txt',JSON.stringify(config));owned=['A','B'];work={type:'CREATE_PROGRAM'};await scan(ns);s=JSON.parse(data.get(AUG_STATUS));assert.notEqual(s.action?.type,'install');work=null;await scan(ns);s=JSON.parse(data.get(AUG_STATUS));assert.equal(s.action.type,'install');
 // Dedicated hacker faction backdoor worker follows discovered route and returns home.
 const {main:unlock}=await import(pathToFileURL(join(tmp,'nexus-faction-unlock.js')));
 let connected='home',backdoored=false;const n={...ns,scan:h=>h==='home'?['CSEC']:['home'],getServer:h=>({isConnectedTo:h===connected,hasAdminRights:true,requiredHackingSkill:50,backdoorInstalled:h==='CSEC'&&backdoored}),singularity:{...ns.singularity,connect:h=>{connected=h;return true;},installBackdoor:async()=>{assert.equal(connected,'CSEC');backdoored=true;}}};
 config.augCompany=false;data.set('nexus-settings.txt',JSON.stringify(config));factions=[];await unlock(n);assert(backdoored);assert.equal(connected,'home');
 console.log('PASS: augmentation dependency plan, actual scan/purchase, semi/manual/auto reset safeguards, changed queue, city conflict and invite joining, automatic backdoor');
}

{
 const {settings,gameAccess}=await import(pathToFileURL(join(tmp,'nexus-common.js')));
 const {augConfigKey,augEpoch,AUG_STATUS}=await import(pathToFileURL(join(tmp,'nexus-aug-control.js')));
 const {main:activity}=await import(pathToFileURL(join(tmp,'nexus-aug-activity.js')));
 const {main:company}=await import(pathToFileURL(join(tmp,'nexus-faction-company.js')));
 const state={augMode:'semi-automatic',augWork:true,augDonate:true,augDonationBudget:100,cash:0,augReserve:0,augBudget:100,augCompany:true,augCompanyTarget:'ECorp',augUnlock:true};
 const data=new Map([['nexus-settings.txt',JSON.stringify(state)],['nexus-startup.txt','full']]);let work=null,workStarts=0,donations=0,companyStarts=0;
 const ns={args:[],read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),getResetInfo:()=>({currentNode:4,ownedSF:new Map(),lastNodeReset:1,lastAugReset:1}),getServerMoneyAvailable:()=>1e9,getFavorToDonate:()=>150,fileExists:()=>true,getPlayer:()=>({factions:['CyberSec'],skills:{hacking:100,intelligence:0},jobs:{ECorp:'Software Intern'},mults:{faction_rep:1}}),
  singularity:{getCurrentWork:()=>work,getFactionWorkTypes:()=>['hacking'],getFactionRep:()=>0,getFactionFavor:()=>150,getAugmentationRepReq:()=>100,getAugmentationPrice:()=>100,workForFaction:(f,t)=>{workStarts++;work={type:'FACTION',factionName:f,factionWorkType:t,cyclesWorked:0};return true;},donateToFaction:(f,amt)=>{assert.equal(amt,Math.ceil(100*1e6/.75));donations++;return true;},checkFactionInvitations:()=>[],getFactionInviteRequirements:()=>[{type:'companyReputation',company:'ECorp',reputation:400000}],getCompanyRep:()=>0,workForCompany:c=>{companyStarts++;work={type:'COMPANY',companyName:c,cyclesWorked:0};return true;}}};
 const make=a=>data.set(AUG_STATUS,JSON.stringify({epoch:augEpoch(ns),time:Date.now(),key:augConfigKey(settings(ns)),action:a,work}));
 assert.equal(gameAccess(ns).profile.FactionWorkRepGain,.75);
 make({type:'work',faction:'CyberSec',rep:100,id:'work'});await activity(ns);assert.equal(workStarts,1);
 work={type:'CREATE_PROGRAM'};make({type:'work',faction:'CyberSec',rep:100,id:'work'});await activity(ns);assert.equal(workStarts,1);
 work=null;make({type:'donate',name:'A',faction:'CyberSec',rep:100,id:'donate'});await activity(ns);assert.equal(donations,1);
 await company(ns);assert.equal(companyStarts,1);
 console.log('PASS: live-style faction work, existing manual work protection, BN4 donation conversion, company work eligibility');
}

// 3.1.1 boot investment and idle-work safeguards.
{
 const {portInvestment,main:buyPorts}=await import(pathToFileURL(join(tmp,'nexus-boot-ports.js')));
 const {economy}=await import(pathToFileURL(join(tmp,'nexus-economy.js')));
 const {main:planner,INCOME_PLAN,INCOME_OWNER}=await import(pathToFileURL(join(tmp,'nexus-boot-income-plan.js')));
 const {main:income}=await import(pathToFileURL(join(tmp,'nexus-boot-income.js')));
 const reset={currentNode:4,ownedSF:new Map(),ownedAugs:new Set(),lastNodeReset:1,lastAugReset:2},profile=economy(reset);
 const c={enabled:true,paused:false,root:true,programs:true,programMode:'purchase-first',programTor:true,bootFastPorts:true,bootSaveCash:true,cash:1000000,homeBudget:100,homeTarget:256};
 const servers=[{root:false,ports:1,ram:64},{root:false,ports:2,ram:128}];
 assert.equal(portInvestment(c,profile,32,2000000,false,[],servers,null).name,'BruteSSH.exe');
 assert.equal(portInvestment(c,profile,32,1500000,false,[],servers,null),null,'reserve');
 assert.equal(portInvestment(c,profile,32,100000000,false,[],servers,null),null,'HOME affordable first');
 assert.equal(portInvestment(c,profile,32,2000000,false,[],[{root:false,ports:2,ram:64}],null),null,'no immediate capacity');
 assert.equal(portInvestment({...c,programMode:'create-only'},profile,32,2000000,false,[],servers,null),null);
 let money=2000000,tor=false,work=null,hacking=10,started=0,stopped=0;const owned=new Set(['NUKE.exe']),data=new Map([['nexus-settings.txt',JSON.stringify(c)],['nexus-startup.txt','staged']]);
 const ns={args:['bootstrap'],getResetInfo:()=>reset,read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),getServerMaxRam:h=>h==='home'?32:64,getServerMoneyAvailable:()=>money,
  scan:h=>h==='home'?['server']:['home'],hasRootAccess:h=>h==='home',getServerNumPortsRequired:()=>1,hasTorRouter:()=>tor,fileExists:f=>owned.has(f),
  getPlayer:()=>({skills:{hacking,intelligence:0}}),enums:{CrimeType:{a:'A',b:'B'}},singularity:{
   purchaseTor:()=>{tor=true;money-=200000;return true},getDarkwebProgramCost:()=>500000,purchaseProgram:f=>{owned.add(f);money-=500000;return true},
   getCrimeStats:n=>({time:1000,money:n==='A'?1000:5000}),getCrimeChance:n=>n==='A'?1:.1,getCurrentWork:()=>work,
   commitCrime:n=>{started++;work={type:'CRIME',crimeType:n,cyclesWorked:0};return 1000},stopAction:()=>{stopped++;work=null;return true}
  }};
 await buyPorts(ns);assert(owned.has('BruteSSH.exe'));assert.equal(money,1300000);
 await planner(ns);assert.equal(JSON.parse(data.get(INCOME_PLAN)).best.name,'A');
 work={type:'FACTION',factionName:'CyberSec'};await income(ns);assert.equal(started,0);
 work=null;await income(ns);assert.equal(started,1);assert(data.get(INCOME_OWNER));
 hacking=100;await income(ns);assert.equal(stopped,1,'yield to next port opener');
 hacking=10;await income(ns);assert.equal(started,2);ns.args=['release'];await income(ns);assert.equal(stopped,2);
 work={type:'CRIME',crimeType:'B',cyclesWorked:1};await income(ns);assert.equal(stopped,2,'manual crime untouched');
 console.log('PASS: startup port ROI, reserve and HOME-first policy; actual purchase, expected in-game income ranking, manual-work protection and release');
}

// 3.1.2 report-driven BN4 cash bridge selection and contract regression.
{
 const {cashBridge,batchTrialResult}=await import(pathToFileURL(join(tmp,'nexus-start-plan.js')));
 const {main:supervise}=await import(pathToFileURL(join(tmp,'nexus-supervisor.js')));
 const {solve,verifiedSingleTry}=await import(pathToFileURL(join(tmp,'nexus-contracts.js')));
 const c={mode:'adaptive',earlyCash:true,bitNodeAware:true,reserve:0,enabled:true,hacking:true,paused:false};
 assert(cashBridge(c,4,92,1236,11.75,1.7),'reported BN4 scenario');
 assert(cashBridge(c,4,305,1964,11.75,1.7),'3.1.11 premature promotion prevented');
 assert(cashBridge(c,4,300,3000,11.75,1.7),'still insufficient timed worker capacity');
 assert(!cashBridge(c,4,300,7000,11.75,1.7),'promotion after skill and capacity increase');
 assert(!cashBridge(c,4,305,1964,1.7,1.7),'cheap timed workers do not need bridge');
 const status=(age,actualMoney,moneyRam)=>({time:1000000,pipeline:{started:1000000-age,actualMoney,moneyRam}});
 assert.equal(batchTrialResult(status(299999,0,0),1000000,19873),null);
 assert.equal(batchTrialResult(status(300000,0,0),1000000,19873),'no money batches after 5 minutes');
 assert.equal(batchTrialResult(status(600000,6000000,100),1000000,19873),'batch earnings below 80% of cash bridge');
 assert.equal(batchTrialResult(status(600000,12000000,100),1000000,19873),'profitable trial');
 assert.equal(batchTrialResult(status(600000,0,0),1020000,19873),null);
 assert(!cashBridge({...c,mode:'batch'},4,92,1236,11.75,1.7,true),'manual batch override');
 assert(!cashBridge(c,1,92,1236,11.75,1.7),'other BitNodes unchanged');
 assert(cashBridge(c,4,350,3000,11.75,1.7,true),'stalled engine fallback');
 const mockRam={'nexus-boot.js':13.05,'nexus-supervisor.js':3.9,'dashboard.js':8.45,'nexus-core.js':11.95,'nexus-batch.js':41.85,'nexus-h.js':11.75,'nexus-g.js':11.8,'nexus-w.js':11.8,'nexus-boot-h.js':1.7,'nexus-boot-g.js':1.75,'nexus-boot-w.js':1.75};
 async function route(level,network,expected,existing){
  const data=new Map([['nexus-settings.txt',JSON.stringify(c)]]),runs=[],killed=[],live=[{filename:'nexus-supervisor.js',pid:1,threads:1},{filename:'dashboard.js',pid:2,threads:1},{filename:existing,pid:3,threads:1},{filename:'nexus-w.js',pid:4,threads:10}];
  const ns={pid:1,args:[],getHostname:()=> 'home',disableLog(){},print(){},tprint(){},fileExists:()=>true,read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),getResetInfo:()=>({currentNode:4,ownedSF:new Map()}),getHackingLevel:()=>level,
   ps:h=>h==='home'?live:[],scan:h=>h==='home'?['remote']:['home'],hasRootAccess:()=>true,getServerMaxRam:h=>h==='home'?256:network-256,
   getServerUsedRam:h=>h==='home'?live.reduce((n,p)=>n+(mockRam[p.filename]||0)*p.threads,0):0,getScriptRam:f=>mockRam[f]||4,
   kill:id=>{killed.push(id);const i=live.findIndex(p=>p.pid===id);if(i>=0)live.splice(i,1);return true;},
   run:(f,n,...args)=>{runs.push({f,args});return 5;},sleep:async()=>{throw Error('END');}};
  await assert.rejects(supervise(ns),/END/);assert.equal(runs.at(-1).f,expected);assert(!killed.includes(2),'regular dashboard preserved');assert(!killed.includes(1),'supervisor preserved');
  if(expected==='nexus-boot.js')assert.deepEqual(runs.at(-1).args,['supervised','no-ui']);
 }
 await route(92,1236,'nexus-boot.js','nexus-batch.js');
 await route(305,1964,'nexus-boot.js','nexus-batch.js');
 await route(300,7000,'nexus-batch.js','nexus-boot.js');
 // 3.1.16: HOME is full, a supervised cash bridge has no dashboard, and
 // an old updater accidentally passed no-ui to the supervisor.
 {
 const {main:open}=await import(pathToFileURL(join(tmp,'nexus-ui.js')));
 const data=new Map([['nexus-settings.txt',JSON.stringify({...c,reserve:6,autoDiagnostics:false})]]);
 const live=[{filename:'nexus-supervisor.js',pid:1,threads:1,args:['no-ui']},{filename:'nexus-boot.js',pid:2,threads:1,args:['supervised','no-ui']},{filename:'nexus-boot-h.js',pid:3,threads:550,args:['n00dles','money']}];
 let free=7.2,loops=0,launched=false;const killed=[];
 const ns={pid:1,args:['no-ui'],getHostname:()=> 'home',disableLog(){},print(){},tprint(){},fileExists:()=>true,read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),getResetInfo:()=>({currentNode:4,ownedSF:new Map()}),getHackingLevel:()=>457,
  ps:h=>h==='home'?live:[],scan:h=>h==='home'?['remote']:['home'],hasRootAccess:()=>true,getServerMaxRam:h=>h==='home'?1024:3388,getServerUsedRam:h=>h==='home'?1024-free:0,
  getScriptRam:f=>mockRam[f]||4,kill:id=>{killed.push(id);return true;},
  run:(f,n,...args)=>{assert.equal(f,'dashboard.js');assert(free>=8.45+6);assert.deepEqual(args,['tail']);launched=true;live.push({filename:f,pid:4,threads:1});return 4;},
  sleep:async()=>{if(++loops===1){assert.equal(data.get('nexus-ui-reserve.txt'),'8.45');assert(!launched);free=16;}else throw Error('END');}};
 await open({...ns,args:['tail'],run:()=>{throw Error('launcher should queue instead of launching');}});
 assert.equal(data.get('nexus-ui-request.txt'),'tail');assert.equal(data.get('nexus-ui-enabled.txt'),'on');
 await assert.rejects(supervise(ns),/END/);
 assert(launched);assert.equal(data.get('nexus-ui-reserve.txt'),'0');assert.deepEqual(killed,[]);
 console.log('PASS: full HOME dashboard request queues, drains worker RAM, opens once affordable, never kills active money work');
 }

 assert.equal(solve('Encryption II: Vigenère Cipher',['DASHBOARD','LINUX']),'OIFBYZIEX');
 assert.deepEqual(solve('Generate IP Addresses','25525511135').sort(),['255.255.11.135','255.255.111.35'].sort());
 assert.deepEqual(solve('Generate IP Addresses','0000'),['0.0.0.0']);
 assert.deepEqual(solve('Spiralize Matrix',[[1,2,3],[4,5,6],[7,8,9]]),[1,2,3,6,9,8,7,4,5]);
 assert.deepEqual(solve('Spiralize Matrix',[[1],[2],[3]]),[1,2,3]);
 assert.deepEqual(solve('Spiralize Matrix',[[1,2,3]]),[1,2,3]);
 assert.equal(solve('Algorithmic Stock Trader II',[7,1,5,3,6,4]),7);
 assert.equal(solve('Algorithmic Stock Trader I',[7,1,5,3,6,4]),5);
 assert.equal(solve('Algorithmic Stock Trader I',[8,6,4,2]),0);
 assert.equal(solve('Total Number of Primes',[0,20]),8);
 assert.equal(solve('Total Number of Primes',[2,2]),1);
 assert.equal(solve('Total Number of Primes',[0,1]),0);
 assert.equal(solve('Total Number of Primes',[0,1000000]),78498);
 assert.equal(solve('Total Number of Primes',[0,6000000]),412849);
 // New contracts reported by the 3.1.9 diagnostic. Check jump answers against
 // independent shortest-path dynamic programming over all five-cell arrays.
 for(let k=0;k<1024;k++){
  const a=Array.from({length:5},(_,i)=>(k>>(2*i))&3);
  const dist=Array(a.length).fill(Infinity);dist[0]=0;
  for(let x=0;x<a.length;x++)for(let y=x+1;y<=Math.min(x+a[x],a.length-1);y++)dist[y]=Math.min(dist[y],dist[x]+1);
  assert.equal(solve('Array Jumping Game II',a),Number.isFinite(dist.at(-1))?dist.at(-1):0);
 }
 assert.equal(solve('Array Jumping Game II',[2,3,1,1,4]),2);
 assert.equal(solve('Array Jumping Game II',[3,2,1,0,4]),0);
 assert.equal(solve('Compression I: RLE Compression','aaaaabccc'),'5a1b3c');
 assert.equal(solve('Compression I: RLE Compression','aAaAaA'),'1a1A1a1A1a1A');
 assert.equal(solve('Compression I: RLE Compression','111112333'),'511233');
 assert.equal(solve('Compression I: RLE Compression','z'.repeat(19)),'9z9z1z');
 for(let n=1;n<=100;n++){
  const plain='a'.repeat(n)+'B'.repeat(101-n)+'12345';
  const code=solve('Compression I: RLE Compression',plain);
  let decoded='';for(let i=0;i<code.length;i+=2)decoded+=code[i+1].repeat(Number(code[i]));
  assert.equal(decoded,plain);assert.equal(code.length,2*(Math.ceil(n/9)+Math.ceil((101-n)/9)+5));
 }
 assert.equal(solve('Encryption I: Caesar Cipher',['DE A XYZ',3]),'AB X UVW');
 for(let shift=0;shift<26;shift++){
  const plain='ABCDEFGHIJKLMNOPQRSTUVWXYZ ABC';
  const code=solve('Encryption I: Caesar Cipher',[plain,shift]);
  assert.equal(solve('Encryption I: Caesar Cipher',[code,(26-shift)%26]),plain);
 }
 assert.equal(solve('Encryption I: Caesar Cipher',['bad',3]),undefined);
 assert.equal(solve('Array Jumping Game II',[2,-1,0]),undefined);
 assert(!verifiedSingleTry('Array Jumping Game II',[2,3,1],1));
 assert.equal(solve('Array Jumping Game',[2,0,1]),1);
 assert.equal(solve('Array Jumping Game',[1,0,1]),0);
 assert(verifiedSingleTry('Array Jumping Game',[1,0,1],0));
 assert(verifiedSingleTry('Array Jumping Game',[2,0,1],1));
 assert(!verifiedSingleTry('Array Jumping Game',[2,0,1],0));
 assert(!verifiedSingleTry('Other',[2,0,1],1));
 for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++)for(let d=0;d<4;d++){
  const data=[a,b,c,d];assert(verifiedSingleTry('Array Jumping Game',data,solve('Array Jumping Game',data)));
 }
 console.log('PASS: reported BN4 256GB/1236GB scenario selects cash-first engine, preserves regular dashboard, promotes to batch; four observed contract types solved');
}

// 3.1.3 conservative startup cloud investment using measured BN4 income.
{
 const {cloudDecision,startupCloudBenefit,main:cloud}=await import(pathToFileURL(join(tmp,'nexus-cloud.js')));
 const {bootPolicy,economy}=await import(pathToFileURL(join(tmp,'nexus-economy.js')));
 const now=1000000,oldNow=Date.now;Date.now=()=>now;
 const c={enabled:true,hacking:true,cloud:true,mode:'adaptive',bootSaveCash:true,bootCloudInvest:true,cloudPayback:240,budget:5,cash:0};
 let cash=94667585.71,bought=0;
 const s={time:now,ram:1236,bootstrap:true,bootstrapInfo:{savingHome:true,productiveRam:1152.8,workerCapacity:1181.35,hackingCashRateLong:12013.469,netCashRateLong:12663.617,rateWindowSeconds:300,meanProductiveUtilization:.95,homeProgress:{automatic:true,exact:true,required:318160777.49,remaining:223493191.78}}};
 const d=cloudDecision(c,s,now);assert(d.ok&&d.early);
 assert(cloudDecision(c,{...s,bootstrapInfo:{...s.bootstrapInfo,productiveRam:468.5,workerCapacity:1004.4,meanProductiveUtilization:.859}},now).ok,'sustained demand survives a temporary idle snapshot');
 // Actual 3.1.10 telemetry: 80.17% mean productive use, 95.8% current.
 const burst={...s,ram:1644,bootstrapInfo:{...s.bootstrapInfo,productiveRam:1537.7,workerCapacity:1605,hackingCashRateLong:23362.6512465,netCashRateLong:27162.6848,meanProductiveUtilization:.801655186,homeProgress:{automatic:true,exact:true,required:1005388056.87,remaining:907284473.93}}};
 const bd=cloudDecision(c,burst,now);assert(bd.ok&&bd.demand==='bursty');
 assert.equal(bd.perGB,burst.bootstrapInfo.hackingCashRateLong/1605*.5);
 assert(startupCloudBenefit(bd,98103582.94,3520000,64).ok);
 assert(!cloudDecision(c,{...burst,bootstrapInfo:{...burst.bootstrapInfo,productiveRam:1400}},now).ok);
 assert(!cloudDecision(c,{...burst,bootstrapInfo:{...burst.bootstrapInfo,meanProductiveUtilization:.79}},now).ok);
 assert(!cloudDecision(c,{...burst,bootstrapInfo:{...burst.bootstrapInfo,rateWindowSeconds:119}},now).ok);
 assert(!cloudDecision({...c,bootCloudInvest:false},s,now).ok);
 assert(!cloudDecision(c,{...s,bootstrapInfo:{...s.bootstrapInfo,rateWindowSeconds:30}},now).ok);
 assert(!cloudDecision(c,{...s,bootstrapInfo:{...s.bootstrapInfo,homeProgress:{...s.bootstrapInfo.homeProgress,remaining:0}}},now).ok);
 const atGoal={...s,bootstrapInfo:{...s.bootstrapInfo,savingHome:false,homeProgress:{atGoal:true},netCashRateLong:1000000,productiveRam:600}};
 const ordinary=cloudDecision(c,atGoal,now);assert(ordinary.ok&&!ordinary.early&&ordinary.bridge);
 assert.equal(ordinary.perGB,atGoal.bootstrapInfo.hackingCashRateLong/atGoal.bootstrapInfo.workerCapacity*.5);
 assert(!cloudDecision(c,{...atGoal,bootstrapInfo:{...atGoal.bootstrapInfo,hackingCashRateLong:0}},now).ok);
 assert(startupCloudBenefit(d,cash,3520000,64).ok);
 assert(!startupCloudBenefit(d,315000000,3520000,64).ok);
 const bn4=economy({currentNode:4,ownedSF:new Map()});assert(bootPolicy(c,{singularity:true},bn4,true).cloud);assert(!bootPolicy({...c,bootCloudInvest:false},{singularity:true},bn4,true).cloud);
 const data=new Map([['nexus-settings.txt',JSON.stringify({...c,cloudPayback:30})],['nexus-status.txt',JSON.stringify(s)]]);
 const ns={read:f=>data.get(f)||'',write:async(f,v)=>data.set(f,v),getServerMoneyAvailable:()=>cash,getServerMaxRam:()=>64,cloud:{
  getServerNames:()=>[],getServerLimit:()=>25,getRamLimit:()=>1024,getServerCost:r=>r*55000,purchaseServer:(name,r)=>{bought++;cash-=r*55000;assert.equal(r,64);return name;}
 }};
 try{
 await cloud(ns);assert.equal(bought,0,'explicit 30-minute ROI limit respected');
 data.set('nexus-settings.txt',JSON.stringify(c));await cloud(ns);assert.equal(bought,1,'affordable 64GB purchase reduces projected HOME wait');
 let info=JSON.parse(data.get('nexus-cloud-info.txt'));assert(info.purchase.homeTimeSavedSeconds>0);
 await cloud(ns);assert.equal(bought,1,'two minute observation period prevents rapid spending');
 }finally{Date.now=oldNow;}
 console.log('PASS: observed BN4 cloud opportunity, explicit opt-in, full measured window, affordability and ROI limits, HOME wait comparison, purchase cooldown');
}

// Automatic diagnostics timing and ownership, including low-RAM handoff.
{
 const {createAutoDiagnostics,AUTO_DIAG_STATUS,AUTO_DIAG_RESERVE}=await import(pathToFileURL(join(tmp,'nexus-auto-diagnostics.js')));
 const original=Date.now;let now=1000000;Date.now=()=>now;
 const files=new Map(),jobs=[],calls=[];let used=30;
 const ns={pid:1,read:f=>files.get(f)||'',write:async(f,v)=>files.set(f,v),ps:()=>jobs.slice(),
 getScriptRam:f=>f==='nexus-diagnostics.js'?5.25:1.75,getServerMaxRam:()=>32,getServerUsedRam:()=>used,
 kill:pid=>{const i=jobs.findIndex(p=>p.pid===pid);if(i>=0)jobs.splice(i,1);}};
 const c={enabled:true,paused:false,autoDiagnostics:true,reserve:1};
 const launch=(f,...args)=>{calls.push({f,args});jobs.push({filename:f,pid:2,args,threads:1});return 2;};
 const workers=['nexus-boot-w.js'];
 try{
  let owner=await createAutoDiagnostics(ns);await owner.tick(c,true,launch,workers);
  for(let i=0;i<100;i++){now+=3000;await owner.tick(c,true,launch,workers);}
  assert.equal(calls.length,0);await owner.save();
  // Transition from bootstrap to supervisor without starting another warm-up.
  ns.pid=3;owner=await createAutoDiagnostics(ns,true);
  await owner.tick(c,true,launch,workers);
  for(let i=0;i<99;i++){now+=3000;await owner.tick(c,true,launch,workers);}
  assert.equal(calls.length,0);
  jobs.push({filename:workers[0],pid:4,threads:10,args:[]});
  now+=3000;await owner.tick(c,true,launch,workers);
  assert.equal(Number(files.get(AUTO_DIAG_RESERVE)),5.25);assert.equal(calls.length,0);
  used=20;now+=3000;await owner.tick(c,true,launch,workers);
  assert.equal(calls.length,1);assert.equal(calls[0].args[0],1800);assert.equal(calls[0].args[1],'auto');assert.equal(Number(files.get(AUTO_DIAG_RESERVE)),0);
  now+=3000;await owner.tick(c,true,launch,workers);assert.equal(calls.length,1);
  const id=calls[0].args[2];ns.kill(2);files.set('nexus-diagnostics.txt',JSON.stringify({autoSession:id}));
  await owner.tick(c,true,launch,workers);assert.equal(JSON.parse(files.get(AUTO_DIAG_STATUS)).phase,'complete');
  now+=3000000;await owner.tick(c,true,launch,workers);assert.equal(calls.length,1);
  // Disabled and suspended time do not count as warm-up.
  owner=await createAutoDiagnostics(ns);await owner.tick({...c,autoDiagnostics:false},true,launch,workers);
  now+=600000;await owner.tick(c,true,launch,workers);
  now+=600000;await owner.tick(c,true,launch,workers);assert.equal(calls.length,1);
  for(let i=0;i<200;i++){now+=3000;await owner.tick({...c,paused:true},true,launch,workers);}
  assert.equal(calls.length,1);
  // A manual 30-min sample already running satisfies the automatic request.
  await owner.tick(c,true,launch,workers);
  jobs.push({filename:'nexus-diagnostics.js',pid:7,args:[1800],threads:1});
  for(let i=0;i<200;i++){now+=3000;await owner.tick(c,true,launch,workers);}
  assert.equal(calls.length,1);assert.equal(JSON.parse(files.get(AUTO_DIAG_STATUS)).phase,'manual');
 }finally{Date.now=original;}
 console.log('PASS: automatic diagnostics warm-up, bootstrap handoff, RAM reservation, duplicate prevention, completion, pause and manual sample protection');
}

// Running diagnostic metadata and latest query, including pre-update samples.
{
 const {main:diagnose}=await import(pathToFileURL(join(tmp,'nexus-diagnostics.js')));
 const original=Date.now;let now=1798579919000,step=0;
 const data=new Map([['nexus-economy.js',"export const VERSION='3.1.8';"]]),output=[];
 const jobs=[{filename:'nexus-diagnostics.js',pid:1,args:[60,'auto','test'],threads:1},{filename:'nexus-diagnostics.js',pid:2,args:['latest'],threads:1}];
 Date.now=()=>now;
 const base={getHostname:()=> 'home',tprint:s=>output.push(s),print(){},disableLog(){},getResetInfo:()=>({currentNode:4,ownedSF:new Map(),lastNodeReset:1,lastAugReset:2}),getPlayer:()=>({skills:{hacking:304},mults:{}}),scan:()=>[],getScriptName:()=> 'nexus-diagnostics.js',getScriptRam:()=>5.25,hasRootAccess:()=>true,getServerMaxRam:()=>256,getServerUsedRam:()=>10,getServerMaxMoney:()=>0,getServerRequiredHackingLevel:()=>1,ps:()=>jobs.slice(),getMoneySources:()=>({sinceInstall:{hacking:now/100}}),getServerMoneyAvailable:()=>now/100,hasTorRouter:()=>true,read:f=>data.get(f)||'',fileExists:f=>data.has(f),write:async(f,v)=>data.set(f,v),getRunningScript:()=>({onlineRunningTime:120})};
 const latest=()=>diagnose({...base,pid:2,args:['latest']});
 try{
  await latest();assert(output.some(s=>s.includes('approximately')),'legacy running sample estimated');output.length=0;
  await diagnose({...base,pid:1,args:jobs[0].args,sleep:async ms=>{
   await latest();
   assert(output.some(s=>s.includes('currently running: Yes (1 sample)')));
   assert(output.some(s=>s.startsWith('Started: ')&&s.includes('NEXUS 3.1.8')));
   assert(output.some(s=>s.includes('Progress: '+(step?'50.0':'0.0')+'%')));
   assert(output.some(s=>s.includes('No completed diagnostics report yet')));
   output.length=0;now+=ms;step++;
  }});
  assert.equal(step,2);assert.equal(JSON.parse(data.get('nexus-diagnostics.txt')).autoSession,'test');
  jobs.shift();output.length=0;await latest();
  assert(output.some(s=>s.includes('currently running: No')));
  assert(output.some(s=>s.includes('Last diagnostics run completed:')));
  data.set('nexus-diagnostics-active.txt',JSON.stringify({'999':{startMs:now-60000}}));
  output.length=0;await latest();assert(output.some(s=>s.includes('currently running: No')),'stale killed process ignored');
 }finally{Date.now=original;}
 console.log('PASS: latest detects running sample, exact metadata, progress, legacy start estimate, completed history and stale state');
}
}finally{rmSync(tmp,{recursive:true,force:true});}
