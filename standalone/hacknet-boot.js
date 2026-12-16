/** @param {NS} ns */
export async function main(ns) {
    function help() {
        ns.tprint('=== HACKNET BOOTSTRAP HELP ===');
        ns.tprint('Usage: run hacknet-boot.js [reserve] [cash goal] [max payback minutes]');
        ns.tprint('1. reserve: Minimum cash to keep unspent, in dollars (default: 0).');
        ns.tprint('2. cash goal: Stop the script when cash reaches this amount (default: 10000000).');
        ns.tprint('3. max payback minutes: Maximum time for an upgrade to repay its cost (default: 15).');
        ns.tprint('The first node may be purchased even if it exceeds the payback limit.');
        ns.tprint('Example: run hacknet-boot.js 0 10000000 30');
        ns.tprint('Use defaults: run hacknet-boot.js 0');
        ns.tprint('Omitted trailing arguments use their defaults. No arguments shows this help without buying anything.');
    }
    if (ns.args.length === 0 || ns.args.includes('--help') || ns.args.includes('-h')) {
        help();
        return;
    }
    const reserve = Number(ns.args[0] ?? 0);
    const goal = Number(ns.args[1] ?? 10000000);
    const minutes = Number(ns.args[2] ?? 15);
    if (ns.args.length > 3 || ![reserve, goal, minutes].every(Number.isFinite) || reserve < 0 || goal <= reserve || minutes <= 0) {
        ns.tprint('Invalid arguments: reserve must be nonnegative, goal must exceed reserve, and payback must be positive.');
        help();
        return;
    }
    const h = ns.hacknet;
    const fmt = n => '$' + n.toLocaleString('en-US', {maximumFractionDigits: 2});
    const base = (l,r,c) => 1.5*l*Math.pow(1.035,r-1)*(c+5)/6;
    ns.disableLog('ALL');
    let spent = 0, last = 'None';
    while (true) {
        const cash = ns.getServerMoneyAvailable('home');
        const nodes = Array.from({length:h.numNodes()}, (_,i)=>h.getNodeStats(i));
        if (nodes.some(n => n.hashCapacity !== undefined)) {
            ns.tprint('This script supports money-producing Hacknet Nodes, not hash servers.');
            return;
        }
        const income = nodes.reduce((a,n)=>a+n.production,0);
        const mult = nodes.length ? nodes[0].production/base(nodes[0].level,nodes[0].ram,nodes[0].cores) : ns.getHacknetMultipliers().production;
        const options = [];
        function add(name,cost,gain,buy) {
            if (Number.isFinite(cost) && cost>0 && gain>0) options.push({name,cost,gain,buy,payback:cost/gain});
        }
        if(h.numNodes()<h.maxNumNodes()) add('New node',h.getPurchaseNodeCost(),base(1,1,1)*mult,()=>h.purchaseNode()>=0);
        nodes.forEach((n,i)=>{
            add(`Node ${i}: level +1`,h.getLevelUpgradeCost(i,1),n.production/n.level,()=>h.upgradeLevel(i,1));
            add(`Node ${i}: RAM x2`,h.getRamUpgradeCost(i,1),n.production*Math.expm1(n.ram*Math.log(1.035)),()=>h.upgradeRam(i,1));
            add(`Node ${i}: core +1`,h.getCoreUpgradeCost(i,1),n.production/(n.cores+5),()=>h.upgradeCore(i,1));
        });
        // Only reinvest if the upgrade can repay itself before the cash goal.
        const horizon = income>0 ? Math.max(0,(goal-cash)/income) : Infinity;
        const eligible = options.filter(o=>o.payback<=Math.min(minutes*60,horizon) || (!nodes.length && o.name==='New node'));
        // Choose best affordable option, not an expensive upgrade that blocks all progress.
        eligible.sort((a,b)=>a.payback-b.payback);
        const best = eligible.find(o=>o.cost<=cash-reserve && (income===0 || o.payback<(goal-cash)/income));
        ns.clearLog();
        ns.print('=== HACKNET BOOTSTRAP ===');
        ns.print(`Cash: ${fmt(cash)} / ${fmt(goal)}`);
        ns.print(`Nodes: ${nodes.length} | Income: ${fmt(income)}/s`);
        ns.print(`Spent: ${fmt(spent)} | Reserve: ${fmt(reserve)}`);
        ns.print(`Last purchase: ${last}`);
        if(income>0) ns.print(`ETA without more upgrades: ${Math.ceil(horizon)}s`);
        if(cash>=goal) {
            ns.tprint(`Hacknet cash goal reached: ${fmt(cash)}. Purchases stopped; passive income continues.`);
            return;
        }
        if(best) {
            if(best.buy()) { spent+=best.cost; last=`${best.name} (${fmt(best.cost)})`; }
            ns.print(`Buying: ${best.name} | payback ${Math.ceil(best.payback)}s`);
        } else if(eligible.length) {
            ns.print(`Saving for: ${eligible[0].name} (${fmt(eligible[0].cost)})`);
        } else ns.print('Saving cash: no upgrade meets the payback limit.');
        await ns.sleep(best?200:1000);
    }
}
