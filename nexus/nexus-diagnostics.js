/** NEXUS diagnostics: read-only gameplay telemetry; writes nexus-diagnostics.txt.
 * Usage: run nexus-diagnostics.js [sampleSeconds]; default 30, 0 for snapshot.
 */
const OUTPUT='nexus-diagnostics.txt';
const FILES=[
 'nexus-supervisor.txt','nexus-startup.txt','nexus-home-info.txt','nexus-home-status.txt',
 'nexus-program-status.txt','nexus-cloud-info.txt','nexus-cloud-status.txt','nexus-hacknet-status.txt',
 'nexus-contract-status.txt','nexus-stock-access.txt','nexus-update-status.txt',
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
 return {
  time:new Date().toISOString(),timeMs:Date.now(),bitNode:reset.currentNode,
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
/** @param {NS} ns */
export async function main(ns){
 if(ns.getHostname()!=='home'){ns.tprint('Run nexus-diagnostics.js on HOME.');return;}
 if(ns.args.includes('--help')||ns.args.includes('help')){ns.tprint('Usage: run nexus-diagnostics.js [sampleSeconds]; default 30, 0 for immediate snapshot. Output: '+OUTPUT);return;}
 const requested=Number(ns.args[0]??30);
 if(!Number.isFinite(requested)||requested<0||requested>300){ns.tprint('Sample time must be between 0 and 300 seconds.');return;}
 ns.disableLog('ALL');
 const first=snapshot(ns);
 if(requested>0){ns.tprint('Collecting NEXUS diagnostics for '+requested+' seconds. Leave NEXUS running.');await ns.sleep(requested*1000);}
 const last=requested>0?snapshot(ns):first;
 const config=read(ns,'nexus-settings.txt');
 const report={formatVersion:1,note:'Read-only game telemetry. Cash rates include income and expenditure; this diagnostic uses a little HOME RAM while sampling. Missing values mean not available.',
  sampled:requested>0?diff(first,last):{available:false,reason:'Snapshot only'},
  start:requested>0?{time:first.time,cash:first.cash,skills:first.skills,homeRam:first.homeRam,controllerPhase:first.controller.phase,controllerVersion:first.controller.version}:null,
  current:last,settings:config,homeUpgrade:last.controller.homeProgress??last.controller.bootstrapInfo?.homeProgress??null,
  moduleStatus:Object.fromEntries(FILES.map(f=>[f,read(ns,f)]))};
 await ns.write(OUTPUT,JSON.stringify(report,null,2),'w');
 ns.tprint('NEXUS diagnostics saved to '+OUTPUT+'. Use download '+OUTPUT+'; or cat '+OUTPUT+';');
}
