# Trait drift: experience changes personality (D-091)

Status: steps 1 (data and save schema, schema 22), 2 (rules) and 3 (visibility, Inspector only) implemented, step 4 (balance, D-099 table) passed, step 5 (on in New Game, D-100) implemented. Target `v2.3`, `v2.2` is tagged (D-090), so step 1 can start.

## Objective

A human's traits shift with what happens to it, so two humans of the same archetype diverge. Shifts are bounded, explainable, deterministic and absent from old worlds.

## Data model

- `human.personality` stays the current value, so existing readers do not change.
- Optional `human.innate?: Traits`: the birth value, present only when the feature is on. Shift = `personality - innate`.
- Optional `config.traitDrift?: { maxShift: 0.2, dailyReturn: 0.1, gain: 1 }`. Absent = off.
- The rule table is a code constant.

## Rules (values from step 4, D-099, before `gain`)

| Event | Who | Change |
|---|---|---|
| `human.hunted` | hunter | courage +0.03, diligence +0.01 |
| `human.attacked` | victim | courage -0.06, caution +0.06 |
| `human.need_critical` hunger | self | generosity -0.02, caution +0.02 |
| `human.need_critical` thirst | self | caution +0.03, curiosity -0.02 |
| `human.shared_food` | giver / receiver | generosity +0.02 / +0.03 |
| `human.conversed` | each side | sociability +0.025, or -0.02 if its affinity fell |
| `human.declined` | the one refused | sociability -0.045 |
| `structure.built` | builder | patience +0.05, diligence +0.03 |
| `human.found_empty` | self | patience -0.015 |
| `human.discovered` water or shelter | self | curiosity +0.02 |
| `human.born` | both parents | caution +0.06 |

Food discovery is left out: it happens often enough to swamp curiosity.

## Bounds and return

- A shift never exceeds ±`maxShift`; a trait stays in 0..1.
- On a day tick the daily return runs first, then that tick's events.
- An outward push is `delta * (1 - |shift| / maxShift)`; an inward push applies in full.
- When `tick % 1440 === 0`, every shift loses `dailyReturn` of itself. Without this, one-way rules drive long-lived humans to the limit and make them alike.

## Behaviour

- Inheritance: a child inherits from the parents' `innate`, with the same formula, noise and draws as today.
- Determinism: no new random draws. The system runs last in `tick()` (after `wolfSystem`) and reads only events added after `applyCommands`, so live play (`store.issue`) matches replay. Events for a dead human are skipped.
- Creator `set_trait` with drift on sets both `personality` and `innate`, so the edit is permanent and inherited.
- `identity.archetype` never changes. The Inspector shows "now acts like X" when a shift is 0.1 or more and `nearestArchetype(personality)` differs from both `nearestArchetype(innate)` and `identity.archetype`.
- Inspector personality tab shows the difference from birth, for example `56% (+6)`.
- No Event Log entry (D-097). A `human.trait_shifted` event on each outward crossing of 0.1 was measured at 1.49 (`normal`) and 1.19 (`hard`) per human per 5 days (8 seeds x 30 days), over the limit of 1: the daily return pulls a shift under 0.1 and the rules push it back.
- Saves: `SAVE_SCHEMA` takes the next free number (22 at design time). Older saves stay drift-free. Load check: flag on requires seven finite 0..1 values in `innate` and `personality`; flag off requires no `innate`.
- Flag off: no new keys, all golden hashes unchanged. `DEFAULT_CONFIG` stays off. Existing saves never turn it on.

## Implementation steps (one PR each, own branch and worktree)

| Step | Work | Files |
|---|---|---|
| 1. Data | `innate`, config and validation, set at creation, birth and `add_human`, inherit, save schema | `engine/types.ts`, `engine/config.ts`, `engine/createWorld.ts`, `human/birth.ts`, `human/population.ts`, `app/saveGame.ts` |
| 2. Rules | `traitDriftSystem`; `set_trait` sets both | new `human/traitDrift.ts`, `engine/tick.ts`, `engine/commands.ts` |
| 3. Visibility | Inspector | `simulation/selectors.ts`, `ui/HumanInspector.tsx`, `simulation/engine/config.ts` |
| 4. Balance | paired off/on runs, tune `gain` and table | new `tests/balance/traitDrift.balance.ts` |
| 5. Turn on | New Game flag, second golden hash, docs. Needs owner approval of step 4 results | `app/newGameOptions.ts`, `tests/simulation/golden.test.ts`, `docs/` |

## Risks

- Less knowledge sharing: three archetypes sit on the 0.5 generosity threshold, so any drop starts holding back facts.
- Feedback loops (hunting raises courage, courage raises hunting): bounded by the limit and daily return.
- Everyone shifting the same way: measure spread within an archetype.
- Curiosity and courage widen the home range: check thirst and hunger deaths on `hard`.
- Tick time: p99 is already above 25 ms at 30 humans (D-087).

## Verification

Tests: each rule; limits and return; same seed gives the same world with drift on; save and reload mid-run; live versus replay; flag off keeps golden hashes; children inherit `innate`; `set_trait` resets the shift; old and malformed saves.

Balance gate (D-099, replaces the 20-seed gate): 40 seeds x 43,200 ticks per preset, `normal` and `hard`, off against on, on seeds not used for tuning (60-99).

| Measure | Pass |
|---|---|
| Hunger and thirst deaths | Fails only if on exceeds off and a one-sided paired permutation test gives p < 0.05. Founder deaths before day 2 are reported separately |
| Births, and alive at end | At least 90% of off. A ratio from 0.85 to below 0.95 extends the run to 80 seeds (adds 100-139) and is decided once |
| Facts held back | At most 1.5x, measured inside the on run: chance to hold back with current generosity against birth generosity, summed over telling chances |
| Adults with a shift of 0.1 or more | 25 to 60%, adults sampled each day from day 15 to 30, all samples pooled |
| Adults with any trait beyond 0.15 | Under 10% at the end |
| Spread between same-archetype humans | Larger than off |

A prototype outside the repo (8 seeds, children inheriting current values) showed modest effect and no clear survival harm, with facts held back at about 1.5x and `normal` births at 88% of off. Re-measure on the real code.

## Balance results (step 4, `tests/balance/traitDrift.balance.ts`)

### D-099 table and gate: passed

43,200 ticks per run, `gain` 1, `maxShift` 0.2, `dailyReturn` 0.1, seeds not used for tuning. Ratios are on against off.

| Measure | `normal`, 80 seeds (60-139) | `hard`, 40 seeds (60-99) |
|---|---|---|
| Hunger and thirst deaths, off / on | 0 / 0 | 25 / 25 (14 / 14 before day 2) |
| Deaths, one-sided permutation p | 1.00 | 0.59 |
| Births | 0.923 | 1.016 |
| Alive at end | 0.927 | 1.014 |
| Facts held back | 1.23x | 1.21x |
| Adults shifted 0.1 or more | 34.1% | 48.8% |
| Adults beyond 0.15 | 1.1% | 5.1% |
| Spread, off / on | 0.052 / 0.054 | 0.051 / 0.056 |

`normal` was extended: over seeds 60-99, births were 0.918 and alive 0.920, inside the 0.85 to 0.95 band. Only `normal` was extended, and it was decided once on 80 seeds. Drift still lowers `normal` births by about 8%.

Step 5 checks before turning drift on:

- `easy`, 40 seeds (60-99), same gate, passed: deaths 1 / 0, births 0.998, alive at end 1.000, held back 1.24x, shifted 0.1 or more 32.7%, beyond 0.15 1.1%, spread 0.048 / 0.056.
- Tick time, `normal` with 30 humans, seeds 1-3 x 14,400 ticks: `traitDriftSystem` median 0.002 ms, p99 0.012 ms (limit 0.25 ms). Whole tick off / on: median 10.0 / 11.5 ms, p99 32.0 / 34.8 ms. The two worlds behave differently, so the whole-tick numbers do not isolate drift.

Not measured: balance with options outside the three presets (for example 30 humans).

### Previous table (before D-099): not passed

20 seeds x 43,200 ticks per preset unless stated, `maxShift` 0.2, `dailyReturn` 0.1. **The gate is not met robustly. Drift stays off.** Ratios are on against off.

| Run | Preset | Hunger and thirst deaths (off / on) | Births | Held back | Shifted 0.1+ | Beyond 0.15 | Fails |
|---|---|---|---|---|---|---|---|
| `gain` 1, seeds 0-19 | `normal` | 0 / 0 | 0.91 | 1.38 | 26.5% | 0% | none |
| `gain` 1, seeds 0-19 | `hard` | 14 / 17 | 1.04 | 1.40 | 53.6% | 3.9% | deaths |
| `gain` 0.9, seeds 0-19 | `normal` | 0 / 0 | 1.06 | 1.41 | 22.9% | 0.4% | shifted |
| `gain` 0.9, seeds 0-19 | `hard` | 14 / 16 | 1.01 | 1.53 | 41.2% | 1.1% | held back |
| `gain` 1, seeds 20-39 | `normal` | 1 / 0 | 0.90 (0.896) | 1.56 | 16.5% | 0% | births, held back, shifted |
| `gain` 1, seeds 20-39 | `hard` | 7 / 11 | 0.93 | 1.65 | 39.8% | 4.1% | deaths, held back |
| `gain` 1, 40 seeds | `normal` | 1 / 0 | 0.90 | 1.47 | 21.8% | 0% | shifted |
| `gain` 1, 40 seeds | `hard` | 21 / 28 | 0.98 | 1.52 | 46.9% | 4.0% | deaths, held back |

Seeds 20-39 were added to measure noise and are not part of the gate. Spread between same-archetype humans was larger than off in every row.
