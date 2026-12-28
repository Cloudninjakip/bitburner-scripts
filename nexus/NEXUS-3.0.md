# NEXUS 3.0.5 — scalable continuous HWGW
## Update or clean installation
On HOME, stop old workers from the dashboard (if needed to free installer RAM), then paste:
```
wget https://raw.githubusercontent.com/Cloudninjakip/bitburner-scripts/main/nexus/update-3-0-5.js nexus-3-0-5-update.js;
run nexus-3-0-5-update.js;
```
Wait for the installer to finish, then:
```
run start.js;
```
The full installer and update contain the same bundled script set. Existing settings, faction/favor data, stock history, purchased servers, and unrelated scripts are preserved. A settings backup is made. In-flight NEXUS workers are stopped and restarted under the new scheduler, so targets may need preparation. Reopen the dashboard at any time with `run nexus-ui.js;`. Existing 2.x incremental updaters are historical; do not run them over 3.x.

## Pipeline
- Adaptive/batch mode targets multiple servers concurrently when Target is auto. Manual target still pins exactly one server. The low-RAM basic fallback, XP mode, and manual Basic mode remain.
- Continuously schedules hack, weaken, grow, weaken with separate landing slots. The scheduler no longer waits for an entire wave or enforces the old 32-batch cap. Targets are ranked and selected based on estimated demand, available worker memory, and process capacity.
- Each action begins with an adjusted `additionalMsec` deadline. Hack and grow are atomic in HWGW; weakening may span hosts. Actual cores are used when Formulas.exe is available. New batches use current player/server stats and a conservative grow margin. Without Formulas, standard calls are used.
- Independent preparation, batch rollback on partial launch failure, worker completion receipts on a controller-specific port, missing-worker audits, and resynchronization when money/security drift or timing violations occur.
- The process budget ramps up based on available RAM (automatic max 6,000), and backs off in response to measured scheduler lag or timing failures. The landing gap adapts between 250 and 1,000 ms. Settings exposes an optional process cap (0 = automatic). These are safety controls; maximum RAM utilization is not guaranteed, especially when process capacity/timing is the bottleneck.
- The maximum steal setting is a ceiling, subject to the minimum one-thread hack and safe batch fraction. When RAM is plentiful, the planner prefers larger profitable batches; when scarce it compares candidate batch profitability per GB. This is a heuristic, not a proof of global optimality.
- Hash-generating Hacknet servers are excluded from the worker pool to avoid reducing hash production. HOME retains selected maintenance headroom when it fits.
- After launch, expect an initial delay roughly equal to a target's weaken time before earnings start. Prepared targets can begin their pipeline while others prepare.

## Dashboard
New Pipeline tab: selected targets, preparation, queued (awaiting hack) and settling batches, RAM utilization by host, active processes and automatic cap, timing gap, lag, failures and resyncs, actual worker-reported hacking income (one-second/minute/hour samples), average realized income per completed batch, target-specific income, projected steady-state income, and game-reported money-source rates (including expenses). The module rates cover all game activity, not only NEXUS. Estimates are not guarantees; actual worker receipts restart when the engine restarts. Basic engine does not supply the new pipeline telemetry.

## Cloud
Automatic server purchases now require high utilization, evidence that RAM is limiting rather than process capacity, and an estimated payback inside the configured limit (default 30 minutes). Small early-game networks can still bootstrap if constrained. Existing servers are never deleted. The estimate assumes half the current projected income per worker GB as a conservative approximation, not a guarantee. The original cash reserve and purchase-budget percentage remain enforced. A blocked upgrade displays its reason.

## Validation and known limits
Syntax checked all embedded modules and installer. Deterministic mock runs cover standard and Formulas planners, multiple concurrent pipelines, recurring completions, missing worker recovery, launch rollback, RAM/placement limits, deadline spacing, process cap, rolling income and cloud demand/ROI. Not tested inside a live Bitburner session; browser throttling, rapid skill changes, and heavy late-game simulation can still affect timing. Use the Pipeline tab to identify any lag or repeated resyncs. Keep the game running in the foreground when possible.

## 3.0.1 compatibility fix
Migrated completion messaging to the supported `ns.port.getHandle`, `NetscriptPort.isEmpty` and `ns.port.tryWrite` methods. Removed deprecated calls from the controller and all three worker scripts. Existing NEXUS 3.0 settings are preserved. The mock suite now checks the new API and worker receipt retry behavior.

## 3.0.2 utilization update
- Expands automatic target selection based on observed *productive* RAM usage, not purely estimated full pipelines. Prepares multiple additional ranked targets while existing targets warm up. Preparation is capped to avoid starving income batches.
- Default spare-RAM XP fallback runs weaken on a separate target, with a configurable utilization goal (95% by default). XP workers are chunked and preemptible: money/preparation reclaim their RAM and process slots without stopping unrelated HWGW batches. The target goal is not a hard maximum. Manual target still pins money generation to that host. Pure XP mode remains unchanged. Filler can be disabled in Settings.
- Process ceiling can grow beyond the previous automatic 6,000 limit when measured money-worker RAM density justifies it, with a safety ceiling of 10,000 and lag-based throttling. A manual override still takes precedence.
- Pipeline reports money, prep, XP, actual free and reclaimable RAM separately; cloud ROI ignores XP filler so high utilization alone does not drive purchases.
- Tests cover additional parallel preparation, XP utilization over 90%, preemption, manual pinning, ROI guard, and legacy scheduler recovery. This does not guarantee live utilization or immediate money, especially after a reset. Heavy XP changes can still increase skill and trigger target resync.

## 3.0.3 low-RAM BitNode bootstrap
- `start.js` measures actual script RAM costs and automatically selects lightweight bootstrap below 64 GB HOME, or whenever the full controller/dashboard plus worker headroom cannot fit. No full dashboard/supervisor is needed during bootstrap.
- Boot uses minimal one-operation hack/grow/weaken scripts, auto-rooting, live basic target estimates and concurrent simple actions across eligible targets. Prefer relatively quick and inexpensive preparation; spare RAM can farm XP. It doesn't need Formulas.exe or Singularity.
- A lightweight dashboard opens only when it fits with at least two worker threads. `run start.js no-ui;` leaves more RAM for workers. `run nexus-ui.js;` reopens the appropriate dashboard. Lite panel offers core controls and reads status without loading high-RAM APIs.
- Optional modules remain opt-in and rotate when they fit; chosen modules receive temporary HOME headroom. Cash reserve and spending budget remain unchanged. Large or locked APIs are deferred. HOME upgrades still require Singularity unless upgraded manually.
- Auto handoff to normal supervisor/dashboard when actual measured costs, user reserve and working headroom fit. In-flight boot workers are stopped at the handoff. The full scheduler is unchanged except for version and startup logic.
- Tests simulate 32 GB HOME, rooting and worker earnings, optional module scheduling, and promotion after a RAM upgrade. Mock script costs are illustrative; live BitNode costs differ. In extreme RAM-restricted scenarios the bootstrap itself may not fit; try `run nexus-boot.js no-ui;` if the launcher is the restriction.

## 3.0.4 Lite UI log fix
The Lite UI disables automatic Netscript logging before rendering, preventing recurring sleep/read/write messages from pushing the controls out of the floating window. Existing 3.0.3 users can download and run `nexus/lite-ui-fix.js` to replace only the Lite UI; existing hacking workers and settings are untouched. The bootstrap automatically reopens the panel when RAM permits.

## 3.0.5 cash-first bootstrap
- Ranks actual expected cash using current server money, chance, percentage and action time; opportunistically hacks before full preparation. Replenishes toward 60%, or 90% when a single grow can reach it, rather than waiting for 85% to start, weakens only when security is materially reducing profitability, and limits concurrent speculative preparation on small fleets.
- New **Prioritize saving for HOME RAM** bootstrap-only toggle defaults on. While enabled, defer Hacknet, purchased servers, stock automation and paid program/TOR purchases until full engine handoff. Existing enabled module flags, reserve and budgets remain intact. Program creation, contracts and enabled Singularity HOME upgrades may still run if they fit. Turn savings off if those other income sources are more useful in your BitNode. HOME upgrades without Singularity remain manual.
- Lite dashboard reports net cash change per second (over up to 60 seconds), currently hacking/preparing/XP thread counts and latest action decisions. Net cash is not gross script income.
- Tests cover immediate collection from a low-money server, necessary grow/weaken, early cash collection at 32 GB, preserved module toggles, and cash-saving behavior. Actual income depends on BitNode multipliers, hacking skill, unlocked servers and timing; this is not a guaranteed increase in late-game throughput.

## 3.0.6 BitNode-aware startup and automatic updates
- Startup reads the active BitNode and uses the v3.0.2 economic multiplier table (BN12 scales with its Source-File level). Basic game APIs already reflect node multipliers; NEXUS does not apply them twice. Hacknet estimated first-node production now includes player and node multipliers even before Formulas.exe; no automatic purchase bypasses the payback setting. Cloud bootstrap purchases require a positive measured income projection; actual prices include node modifiers.
- Automatic startup essentials default on: enable Singularity HOME upgrades and free program creation, prioritizing port openers; attempt supported coding contracts with safeguards. The underlying module toggles are preserved. Turn off Automatic startup essentials to opt out, then choose the modules manually. Existing work is never cancelled. Coding contracts do not always pay cash.
- While saving for HOME, use 100% of available cash **after the configured reserve** for HOME upgrades by default. The normal HOME budget remains unchanged; this override can be disabled. Optional paid purchases are deferred. BitNode 8, where scripts pay no cash, switches to XP and permits explicitly enabled stock trading; it never automatically enables trading or takes over a portfolio without the user's existing stock toggle.
- HOME cost/ETA uses a recent live quote when available, otherwise a node-adjusted estimate. Net income is a rolling cash change, not guaranteed future income. Full engine can start without the heavy dashboard; it uses the Lite dashboard if affordable and promotes automatically when the full dashboard fits. The full controller reserves launch/maintenance RAM as jobs finish.
- Auto-update is enabled by default, configurable in Settings/Lite. While NEXUS is active and unpaused, the one-shot updater runs at most every 15 minutes when RAM permits. It fetches only this repository's nexus/version.txt and a matching versioned installer, validates version and expected installer structure (not a cryptographic signature), and restarts NEXUS safely using its saved settings and UI preference. A failed download or invalid installer leaves the current files intact. An update stops NEXUS workers briefly; unrelated scripts are not stopped. Manually request a check with `run nexus-update-check.js now;`.
- First manual installation with the restart argument opens the floating dashboard (unless page/no-ui is explicitly chosen), making it usable while navigating other game pages. Future automatic updates retain the saved floating/full-page preference and last full dashboard tab. No forced navigation back to the custom page.
- Installation: `home; wget https://raw.githubusercontent.com/Cloudninjakip/bitburner-scripts/main/nexus/update-3-0-6.js nexus-update-3-0-6.js; run nexus-update-3-0-6.js restart;` Once installed, future releases published with their matching version manifest are detected automatically. There is no live-game test in this workspace; mocked tests validate the decision rules, staged plan, update version validation and restart/settings preservation, as well as previous scheduler regressions.

## 3.0.7 program automation compatibility hotfix
- Fixed the missing `runtimeSettings` import in `nexus-programs.js` introduced in 3.0.6, which caused a ReferenceError when the program creation worker ran.
- Regression tests now execute the actual program worker main in mocked BitNode 4 (start creation, existing work, paused, and unavailable Singularity), verify every runtimeSettings consumer imports it, and link every embedded module.
- Automatic updates detect 3.0.7. For an immediate update, run `run nexus-update-check.js now;`. If necessary, install the complete `update-3-0-7.js` release with the restart argument; existing settings and unrelated scripts remain intact.

## 3.0.8 manual update dashboard button
- Both the full and Lite dashboard have a **Check for updates now** button and visible updater status. It immediately requests the existing version checker, even if automatic updates are disabled or hacking is paused, without changing settings.
- If HOME RAM is temporarily occupied, the active controller queues the request, reserves RAM as workers finish, then starts a single update checker. A standalone dashboard can launch it directly if RAM permits. Update progress and download/validation errors are displayed; a newer version restarts the engine and restores the saved dashboard. Clicking repeatedly does not start duplicate checks.
- Tests cover both UI handlers, the queued request with insufficient RAM, successful launch, duplicate requests, and standalone launch.
