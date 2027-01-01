/** NEXUS diagnostics: read-only gameplay telemetry; writes a versioned, dated report and nexus-diagnostics.txt (latest).
 * Usage: run nexus-diagnostics.js [sampleSeconds]; default 30, 0 for snapshot; long samples supported.
 */
const OUTPUT='nexus-diagnostics.txt',ACTIVE='nexus-diagnostics-active.txt';
function localTimestamp(ms){
 const d=new Date(ms),pad=(n,w=2)=>String(n).padStart(w,'0');
 const day=pad(d.getFullYear(),4)+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
 const clock=pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds());
 const offset=-d.getTimezoneOffset(),zone='UTC'+(offset>=0?'+':'-')+pad(Math.floor(Math.abs(offset)/60))+':'+pad(Math.abs(offset)%60);
 return {local:day+' '+clock+' '+zone,utc:d.toISOString(),fileStamp:day+'_'+clock.replaceAll(':','-')+'-'+pad(d.getMilliseconds(),3)};
}
function validVersion(value){return typeof value==='string'&&/^\d+\.\d+\.\d+$/.test(value)?value:null;}
function installedVersion(ns,controller){
 const match=ns.read('nexus-economy.js').match(/\bVERSION\s*=\s*['"](\d+\.\d+\.\d+)['"]/);
 return validVersion(match?.[1])||validVersion(controller?.version)||null;
}
function archiveName(ns,ms,version){
 const stem='nexus-diagnostics-v'+(validVersion(version)||'unknown')+'-'+localTimestamp(ms).fileStamp;
 let name=stem+'.txt',i=1;
 while(ns.fileExists(name,'home'))name=stem+'-'+(i++)+'.txt';
 return name;
}
const FILES=[
 'nexus-supervisor.txt','nexus-startup.txt','nexus-home-info.txt','nexus-home-status.txt',
 'nexus-program-status.txt','nexus-cloud-info.txt','nexus-cloud-status.txt','nexus-hacknet-status.txt',
 'nexus-contract-status.txt','nexus-stock-access.txt','nexus-update-status.txt','nexus-auto-diagnostics-status.txt',
 'nexus-boot-ports.txt','nexus-boot-income-status.txt','nexus-boot-income-plan.txt',
 'nexus-faction-unlock.txt','nexus-company-status.txt','nexus-aug-action.txt'
];
const MODULES=[
 'start.js','nexus-supervisor.js','nexus-boot.js','nexus-core.js','nexus-batch.js',
 'dashboard.js','nexus-lite-ui.js','nexus-h.js','nexus-g.js','nexus-w.js',
 'nexus-boot-h.js','nexus-boot-g.js','nexus-boot-w.js',
 'nexus-home.js','nexus-programs.js','nexus-program-tor.js','nexus-program-buy.js',
 'nexus-boot-ports.js','nexus-boot-income.js','nexus-boot-income-plan.js','nexus-cloud.js',
 'nexus-hacknet.js','nexus-contracts.js','nexus-stock.js','nexus-stock-access.js',
 'nexus-aug-scan.js','nexus-aug-buy.js','nexus-aug-activity.js','nexus-aug-install.js',
 'nexus-faction-unlock.js','nexus-faction-company.js','nexus-update-check.js','nexus-diagnostics.js'
];
const PROGRAMS=['NUKE.exe','BruteSSH.exe','FTPCrack.exe','relaySMTP.exe','HTTPWorm.exe','SQLInject.exe','Formulas.exe','AutoLink.exe','DeepscanV1.exe','DeepscanV2.exe','ServerProfiler.exe'];
function read(ns,f){const s=ns.read(f);if(!s)return null;try{return JSON.parse(s);}catch{return s;}}
function safe(fn,fallback=null){try{return fn();}catch{return fallback;}}
const round=n=>Number.isFinite(n)?Math.round(n*1000)/1000:null;
function statusSummary(ns){
 const s=read(ns,'nexus-status.txt');
 if(!s||typeof s!=='object')return {available:false};
 const {paths,candidates,...rest}=s;
 return {...rest,candidateCount:Array.isArray(candidates)?candidates.length:null,eligibleTargets:candidates,ageSeconds:Number.isFinite(s.time)?round((Date.now()-s.time)/1000):null};
}
function snapshot(ns){
 const reset=ns.getResetInfo(),player=ns.getPlayer();
 const hosts=new Set(['home']);for(const h of hosts)for(const n of ns.scan(h))hosts.add(n);
 const homeProcesses={},workerTotals={},networkRows=[];
 let rooted=0,eligible=0,totalRam=0,usedRam=0;
 const own=ns.getScriptName(),ownRam=ns.getScriptRam(own,'home');
 for(const h of hosts){
  if(!ns.hasRootAccess(h))continue;rooted++;
  const max=ns.getServerMaxRam(h),used=ns.getServerUsedRam(h);
  if(ns.getServerMaxMoney(h)>0&&ns.getServerRequiredHackingLevel(h)<=player.skills.hacking)eligible++;
  totalRam+=max;usedRam+=used;
  if(max<=0&&h!=='home')continue;
  networkRows.push({host:h,max,used:round(used),free:round(Math.max(0,max-used))});
  for(const p of safe(()=>ns.ps(h),[])){
   const isNexus=MODULES.includes(p.filename)||p.filename.startsWith('nexus-')||p.filename==='hacknet-boot.js';
   const key=isNexus?p.filename:'Other scripts';
   const ram=ns.getScriptRam(p.filename,h)*p.threads;
   const group=h==='home'?homeProcesses:workerTotals;
   const row=group[key]??={instances:0,threads:0,ram:0};row.instances++;row.threads+=p.threads;row.ram+=ram;
  }
 }
 for(const group of [homeProcesses,workerTotals])for(const row of Object.values(group))row.ram=round(row.ram);
 const s=statusSummary(ns),owned=reset.ownedSF;
 const homeMax=ns.getServerMaxRam('home'),homeUsed=ns.getServerUsedRam('home');
 const sources=safe(()=>ns.getMoneySources().sinceInstall,{})||{};
 const timeMs=Date.now();
 return {
  time:new Date(timeMs).toISOString(),timeMs,nexusVersion:installedVersion(ns,s),bitNode:reset.currentNode,
  sourceFiles:owned instanceof Map?Object.fromEntries(owned):null,nodeResetAt:reset.lastNodeReset,augmentationResetAt:reset.lastAugReset,
  cash:ns.getServerMoneyAvailable('home'),skills:player.skills,tor:ns.hasTorRouter(),
  hackingMultipliers:Object.fromEntries(Object.entries(player.mults||{}).filter(([k])=>k.startsWith('hacking')||k.startsWith('crime')||k.startsWith('hacknet'))),
  programs:Object.fromEntries(PROGRAMS.map(f=>[f,ns.fileExists(f,'home')])),
  homeRam:{max:homeMax,used:round(homeUsed),free:round(homeMax-homeUsed),diagnosticsRam:ownRam,usedExcludingThisReport:round(Math.max(0,homeUsed-ownRam))},
  network:{servers:hosts.size,rooted,eligibleMoneyTargets:eligible,totalRam,usedRam:round(usedRam),rows:networkRows.sort((a,b)=>b.max-a.max)},
  homeProcesses,remoteProcesses:workerTotals,
  moduleRam:Object.fromEntries(MODULES.map(f=>[f,ns.getScriptRam(f,'home')])),
  moneySourcesSinceInstall:sources,controller:s
 };
}
function diff(a,b){
 const seconds=(b.timeMs-a.timeMs)/1000;
 if(!(seconds>0)||a.augmentationResetAt!==b.augmentationResetAt||a.nodeResetAt!==b.nodeResetAt)return {available:false,reason:'No elapsed time or reset occurred'};
 const sourceRates={};for(const key of new Set([...Object.keys(a.moneySourcesSinceInstall),...Object.keys(b.moneySourcesSinceInstall)])){
  const x=a.moneySourcesSinceInstall[key],y=b.moneySourcesSinceInstall[key];
  if(Number.isFinite(x)&&Number.isFinite(y))sourceRates[key]=round((y-x)/seconds);
 }
 return {available:true,seconds:round(seconds),netCashChange:round(b.cash-a.cash),netCashPerSecond:round((b.cash-a.cash)/seconds),hackingLevelChange:b.skills.hacking-a.skills.hacking,homeRamChange:b.homeRam.max-a.homeRam.max,sourceRatesPerSecond:sourceRates};
}
// A PID change means an interval straddles a controller restart or transition.
// Attribute only intervals with matching controller identities at both endpoints.
function enginePoint(ns){
 const map={'nexus-boot.js':'cash-bridge','nexus-core.js':'basic','nexus-batch.js':'batch'};
 const procs=ns.ps('home').filter(p=>map[p.filename]);
 return procs.length===1?{name:map[procs[0].filename],pid:procs[0].pid}:null;
}
export function engineInterval(prev,next){
 if(!prev||!next)return 'unknown';
 return prev.name===next.name&&prev.pid===next.pid?prev.name:'transition';
}
// Lightweight sampling points. Full network scans are only done at the endpoints.
function samplePoint(ns){
 const reset=ns.getResetInfo(),player=ns.getPlayer();
 return {timeMs:Date.now(),engine:enginePoint(ns),nodeResetAt:reset.lastNodeReset,augmentationResetAt:reset.lastAugReset,
  cash:ns.getServerMoneyAvailable('home'),skills:player.skills,homeRam:{max:ns.getServerMaxRam('home')},
  moneySourcesSinceInstall:safe(()=>ns.getMoneySources().sinceInstall,{})||{}};
}
async function observe(ns,first,requested,checkpoint){
 let remaining=requested*1000,prev=first,acceptedMs=0,excludedMs=0,gaps=0,invalid=0,cash=0,level=0,ram=0;
 const sums={},coverage={},engines={};
 while(remaining>0){
  const chunk=Math.min(remaining,30000);
  await ns.sleep(chunk);
  const next=samplePoint(ns),dt=next.timeMs-prev.timeMs;
  // A long delay could be suspend, background throttling, or a clock jump.
  // Do not assume the game was active OR inactive during that interval.
  const delayed=dt>chunk+Math.max(5000,chunk*.5);
  const reset=prev.augmentationResetAt!==next.augmentationResetAt||prev.nodeResetAt!==next.nodeResetAt;
  if(delayed||dt<=0||reset){
   if(delayed)gaps++;else invalid++;
   excludedMs+=Math.max(0,dt);
   ns.print('Diagnostics: excluded delayed or invalid interval ('+round(dt/1000)+' seconds); continuing sampling.');
  }else{
   acceptedMs+=dt;remaining=Math.max(0,remaining-chunk);
   cash+=next.cash-prev.cash;level+=next.skills.hacking-prev.skills.hacking;ram+=next.homeRam.max-prev.homeRam.max;
   const key=engineInterval(prev.engine,next.engine),row=engines[key]||(engines[key]={ms:0,hacking:0,coverage:0,netCash:0,intervals:0});
   row.ms+=dt;row.intervals++;row.netCash+=next.cash-prev.cash;
   const a=prev.moneySourcesSinceInstall.hacking,b=next.moneySourcesSinceInstall.hacking;if(Number.isFinite(a)&&Number.isFinite(b)){row.hacking+=b-a;row.coverage+=dt;}

   for(const [key,value] of Object.entries(next.moneySourcesSinceInstall)){
    const old=prev.moneySourcesSinceInstall[key];
    if(Number.isFinite(value)&&Number.isFinite(old)){sums[key]=(sums[key]||0)+value-old;coverage[key]=(coverage[key]||0)+dt;}
   }
  }
  prev=next;
  await checkpoint(remaining/1000,acceptedMs/1000);
 }
 const seconds=acceptedMs/1000,sourceRates={};
 for(const [key,value] of Object.entries(sums))if(coverage[key]===acceptedMs&&acceptedMs>0)sourceRates[key]=round(value/seconds);
 const byEngine=Object.fromEntries(Object.entries(engines).map(([name,r])=>[name,{seconds:round(r.ms/1000),intervals:r.intervals,hackingIncome:r.coverage===r.ms?round(r.hacking):null,hackingPerSecond:r.coverage===r.ms?round(r.hacking*1000/r.ms):null,netCashChange:round(r.netCash)}]));
 return {requestedSeconds:requested,observedSeconds:round(seconds),byEngine,engineNote:'Approximate attribution using matching controller PID at both 30-second interval endpoints; changed or unknown controllers reported separately.',excludedIntervalSeconds:round(excludedMs/1000),delayedIntervals:gaps,invalidIntervals:invalid,
  note:'Observed intervals are timely script wakeups, not proof of active gameplay. Delayed intervals are excluded from observed rates; wall-clock sample includes all intervals.',
  observed:seconds>0?{available:true,seconds:round(seconds),netCashChange:round(cash),netCashPerSecond:round(cash/seconds),hackingLevelChange:level,homeRamChange:ram,sourceRatesPerSecond:sourceRates}:{available:false,reason:'No valid intervals'}};
}
function diagnosticProcesses(ns){
 return ns.ps('home').filter(p=>p.pid!==ns.pid&&p.filename==='nexus-diagnostics.js'&&
  !p.args?.some(a=>a==='latest'||a==='help'||a==='--help')&&Number.isFinite(Number(p.args?.[0]??30))&&Number(p.args?.[0]??30)>=0);
}
function activeRegistry(ns){
 const old=read(ns,ACTIVE);return old&&typeof old==='object'&&!Array.isArray(old)?old:{};
}
async function saveActive(ns,data){
 const old=activeRegistry(ns),live=new Set(diagnosticProcesses(ns).map(p=>String(p.pid)));
 const next=Object.fromEntries(Object.entries(old).filter(([pid])=>live.has(pid)));
 if(data)next[String(ns.pid)]=data;
 await ns.write(ACTIVE,JSON.stringify(next),'w');
}
function duration(seconds){
 const n=Math.max(0,Math.floor(seconds)),h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;
 return (h?h+'h ':'')+(m||h?m+'m ':'')+s+'s';
}
function printActive(ns){
 const running=diagnosticProcesses(ns),registry=activeRegistry(ns),now=Date.now();
 if(!running.length){ns.tprint('Diagnostics currently running: No');return;}
 ns.tprint('Diagnostics currently running: Yes ('+running.length+' sample'+(running.length===1?'':'s')+')');
 for(const p of running){
  const meta=registry[String(p.pid)],requested=Number(p.args?.[0]??30),kind=p.args?.[1]==='auto'?'automatic':'manual';
  ns.tprint('PID '+p.pid+' | '+kind+' | '+(requested>0?duration(requested)+' sample':'instant snapshot'));
  if(meta&&meta.argsKey===JSON.stringify(p.args||[])&&Number.isFinite(meta.startMs)&&meta.startMs<=now){
   ns.tprint('Started: '+localTimestamp(meta.startMs).local+' | NEXUS '+(meta.version||'version unknown'));
   ns.tprint('Elapsed wall time: '+duration((now-meta.startMs)/1000));
   if(requested>0){
    const remaining=Math.max(0,Number(meta.remainingSeconds)||0),progress=Math.min(100,Math.max(0,(requested-remaining)/requested*100));
    ns.tprint('Progress: '+progress.toFixed(1)+'% | '+duration(remaining)+' sampling remaining (last checkpoint '+localTimestamp(meta.updatedMs).local+')');
    if(remaining>0&&now+remaining*1000<=8640000000000000)ns.tprint('Estimated completion: '+localTimestamp(now+remaining*1000).local+' (if sampling is uninterrupted; approximate)');
   }
  }else{
   // A pre-update running script has no recorded start timestamp.
   const info=safe(()=>ns.getRunningScript(p.pid)),runtime=Number(info?.onlineRunningTime);
   if(Number.isFinite(runtime)&&runtime>=0)ns.tprint('Started: approximately '+localTimestamp(now-runtime*1000).local+' (estimated from game runtime; exact start not recorded)');
   else ns.tprint('Started: unknown (this sample did not record a start timestamp)');
  }
 }
}
/** @param {NS} ns */
export async function main(ns){
 if(ns.getHostname()!=='home'){ns.tprint('Run nexus-diagnostics.js on HOME.');return;}
 if(ns.args.includes('--help')||ns.args.includes('help')){ns.tprint('Usage: run nexus-diagnostics.js [sampleSeconds|latest]; default 30, 0 for immediate snapshot, positive seconds for timed samples (including hours), latest to show running diagnostics and last report time and NEXUS version. Output: timestamped report and '+OUTPUT);return;}
 if(ns.args[0]==='latest'){
  const r=read(ns,OUTPUT);
  const current=installedVersion(ns,statusSummary(ns));
  printActive(ns);
  if(!r||typeof r!=='object'){ns.tprint('Current NEXUS version: '+(current||'Unknown'));ns.tprint('No completed diagnostics report yet.');return;}
  const time=r.timestamps?.completedLocal||(Number.isFinite(r.current?.timeMs)?localTimestamp(r.current.timeMs).local:r.current?.time||'Unknown');
  const recorded=validVersion(r.nexusVersion)||validVersion(r.current?.nexusVersion)||validVersion(r.current?.controller?.version)||validVersion(r.start?.controllerVersion);
  ns.tprint('Last diagnostics run completed: '+time+' | NEXUS '+(recorded||'version unknown'));
  ns.tprint('Current NEXUS version: '+(current||'Unknown')+(current&&recorded&&current!==recorded?' (report was recorded on '+recorded+')':''));
  if(r.reportFile&&ns.fileExists(r.reportFile,'home'))ns.tprint('Archived report: '+r.reportFile+' | download '+r.reportFile+';');
  if(r.sampling)ns.tprint('Observed '+r.sampling.observedSeconds+'s; excluded '+r.sampling.excludedIntervalSeconds+'s of delayed/invalid intervals.');
  ns.tprint('Latest report: download '+OUTPUT+';');return;
 }
 const requested=Number(ns.args[0]??30);
 if(!Number.isFinite(requested)||requested<0||requested>Number.MAX_SAFE_INTEGER/1000){ns.tprint('Sample time must be a nonnegative number of seconds within the supported numeric range.');return;}
 ns.disableLog('ALL');
 const first=snapshot(ns);first.engine=enginePoint(ns);let sampling=null;
 const checkpoint=async(remainingSeconds,observedSeconds)=>saveActive(ns,{startMs:first.timeMs,version:first.nexusVersion,argsKey:JSON.stringify(ns.args),requestedSeconds:requested,remainingSeconds,observedSeconds,updatedMs:Date.now()});
 await checkpoint(requested,0);
 if(requested>0){
  ns.tprint('Collecting NEXUS diagnostics for '+requested+' seconds. Leave NEXUS running.');
  sampling=await observe(ns,first,requested,checkpoint);
 }
 const last=requested>0?snapshot(ns):first;
 const config=read(ns,'nexus-settings.txt');
 const version=last.nexusVersion,file=archiveName(ns,last.timeMs,version),started=localTimestamp(first.timeMs),completed=localTimestamp(last.timeMs);
 const report={formatVersion:5,autoSession:ns.args[1]==='auto'?String(ns.args[2]||''):null,nexusVersion:version,nexusVersionAtStart:first.nexusVersion,reportFile:file,timestamps:{startedLocal:started.local,completedLocal:completed.local,startedUTC:started.utc,completedUTC:completed.utc},note:'Read-only game telemetry. Cash rates include income and expenditure; this diagnostic uses a little HOME RAM while sampling. Missing values mean not available.',
  sampled:requested>0?diff(first,last):{available:false,reason:'Snapshot only'},sampling,
  start:requested>0?{time:first.time,cash:first.cash,skills:first.skills,homeRam:first.homeRam,controllerPhase:first.controller.phase,controllerVersion:first.controller.version,engine:first.engine}:null,
  current:last,settings:config,homeUpgrade:last.controller.homeProgress??last.controller.bootstrapInfo?.homeProgress??null,
  moduleStatus:Object.fromEntries(FILES.map(f=>[f,read(ns,f)]))};
 const content=JSON.stringify(report,null,2);
 await ns.write(file,content,'w');await ns.write(OUTPUT,content,'w');await saveActive(ns,null);
 ns.tprint('NEXUS '+(version||'version unknown')+' diagnostics completed: '+completed.local);
 if(sampling)ns.tprint('Observed '+sampling.observedSeconds+' seconds; excluded '+sampling.excludedIntervalSeconds+' seconds across '+(sampling.delayedIntervals+sampling.invalidIntervals)+' delayed/invalid interval(s).');
 ns.tprint('Archived report: '+file+'; latest: '+OUTPUT);
 ns.tprint('Download with: download '+file+'; or download '+OUTPUT+';');
}
