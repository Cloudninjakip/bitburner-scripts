# NEXUS 2.6.1 — Program acquisition and faction favor

## Upgrading 2.5.1
From Bitburner's HOME terminal:
```
wget https://raw.githubusercontent.com/Cloudninjakip/bitburner-scripts/main/nexus/programs-update.js nexus-programs-update.js;
run nexus-programs-update.js;
```
Wait for the installation-complete message, then:
```
run start.js;
```
The update preserves existing settings and unrelated scripts. It stops NEXUS controllers while replacing them. The full `nexus/install.js` is also updated, but resets settings like previous full installs. Reopen the dashboard using `run nexus-ui.js;`.

## Progression
The default strategy is **purchase-first** (the acquisition module remains opt-in). Enable it in Modules or Progression. It buys a TOR router when needed, purchases affordable missing programs in priority order, and otherwise starts the next available program when idle. Existing player work is not cancelled, including a program already being created. The greater of the shared cash reserve and program cash floor remains unspent. Select create-only or buy-only to override the default. TOR, purchase, and creation workers are staggered to reduce peak RAM. Before BN4/SF4, the official API is locked, so the dashboard provides manual terminal purchase commands, saved progress, and creation estimates. After unlocking, active progress is estimated from work cycles, sampled skills and focus; exact live progress is not exposed by the API.

## Favor
Open the Favor tab and select a joined faction. Enter the current reputation and favor displayed in the game (or request a live snapshot with Singularity), the observed reputation per second, estimated time to recover after each augmentation install, desired favor, and optionally a final reputation target. The donation threshold is read from the game.

The planner compares reset milestones, minimizing estimated future time to the favor goal and optional final rep grind. It applies the game's fractional favor conversion and faction work rate multiplier, counts only additional reputation needed, and includes recovery time per reset. The planned milestones use a discrete favor grid (usually 1 favor); they are estimates and never trigger an installation. The model assumes a constant underlying post-recovery work rate, no donation income, and no gang/special-faction mechanics. It ignores augmentation cost and other factions, and assumes you have augmentations ready to install at each milestone. Recalculate after an install or meaningful change in work rate.

Source formulas: Bitburner v3.0.2, `src/Faction/formulas/favor.ts`, `src/PersonObjects/formulas/reputation.ts`, `src/Work/CreateProgramWork.ts`, `src/Programs/Programs.ts`, and `src/DarkWeb/DarkWebItems.ts`.

## Current-cycle recovery (2.6.1)
The planner reads the last augmentation or BitNode reset timestamp and subtracts elapsed wall-clock time from the configured recovery duration. It includes any remaining recovery once, if the plan grinds reputation in the current cycle, and still includes full recovery after each future install. A manual current-recovery override can be set in minutes (-1 = automatic, 0 = already recovered). The dashboard shows remaining estimated time and the projected total time since the current reset; elapsed time includes idle/offline time. For an existing 2.6.0 install, use `nexus/favor-recovery-update.js` and reopen the dashboard with `run nexus-ui.js;` (the running automation and settings are preserved).
