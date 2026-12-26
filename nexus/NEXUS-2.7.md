# NEXUS 2.7.0 — Formulas.exe
## Update
On HOME with NEXUS 2.6.1:
```
wget https://raw.githubusercontent.com/Cloudninjakip/bitburner-scripts/main/nexus/formulas-update.js nexus-formulas-update.js;
run nexus-formulas-update.js;
```
Wait for installation, then `run start.js;`. Settings and unrelated scripts are preserved; the controllers/dashboard are restarted so they load the updated planner. Existing hack/grow/weaken operations may be stopped on restart. The full installer and cumulative programs updater include this version.

## Formulas
Enabled by default when Formulas.exe is owned; toggle in Settings or Formulas. No Singularity/BN4 requirement. After augmentation installs, the standard planner continues until you reacquire Formulas.exe. Formula errors fall back to standard calculations.

- Hacking: prepared-server ranking by projected expected money per GB-second; XP ranking by expected base experience per weaken thread per second. Prepared ranking is a one-core estimate, not an actual wave result. Automatic target selection retains hysteresis.
- Batch: simulate money after hacks, size growth via growThreads for actual worker cores, model weaken effects per execution host, retain atomic hack/grow operations, optimize finite wave size and steal amount up to configured target (minimum one thread). Uses a small growth safety margin. Money prep also sizes from actual money, including zero.
- Basic: chooses a single grow/hack host and accounts for core bonus; standard fallback if formulas are unavailable.
- Hacknet: exact marginal production including player/BitNode multipliers, official upgrade costs and existing reserve/payback limits. Money-generating nodes only; hash servers are not automated here.
- Favor: selectable current work-rate estimates for hacking, field and security work. Pick an allowed work type and the appropriate focus state. These rates use the current character and share bonus, not predicted future post-reset stats.
- Dashboard: Formulas status, target scores, current planned batch income/steal, Hacknet payback. Estimates are not guaranteed; RAM, skill changes, actual hack chance, server state and scheduler timing affect outcomes.

The adapter uses Bitburner 3.0.2 Formulas API. The formulas methods themselves have zero RAM cost in that version, but gathering extra server/player details may increase controller RAM. The new planner is not a continuously overlapping scheduler; it retains finite waves. Tests cover mocked API fallback, prepared ranking, mixed-core placement, RAM limits, money prep, Hacknet ROI, and faction rate.
