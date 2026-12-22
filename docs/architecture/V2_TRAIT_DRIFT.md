# Trait drift: experience changes personality (D-091)

Status: steps 1 (data and save schema, schema 22), 2 (rules) and 3 (visibility, Inspector only) implemented, steps 4 and 5 not implemented. Target `v2.3`, `v2.2` is tagged (D-090), so step 1 can start.

## Objective

A human's traits shift with what happens to it, so two humans of the same archetype diverge. Shifts are bounded, explainable, deterministic and absent from old worlds.

## Data model

- `human.personality` stays the current value, so existing readers do not change.
- Optional `human.innate?: Traits`: the birth value, present only when the feature is on. Shift = `personality - innate`.
- Optional `config.traitDrift?: { maxShift: 0.2, dailyReturn: 0.1, gain: 1 }`. Absent = off.
- The rule table is a code constant.

## Rules (starting values, before `gain`)

| Event | Who | Change |
|---|---|---|
| `human.hunted` | hunter | courage +0.03, diligence +0.01 |
| `human.attacked` | victim | courage -0.06, caution +0.06 |
| `human.need_critical` hunger | self | generosity -0.04, caution +0.02 |
| `human.need_critical` thirst | self | caution +0.03, curiosity -0.02 |
| `human.shared_food` | giver / receiver | generosity +0.02 / +0.03 |
| `human.conversed` | each side | sociability +0.01, or -0.02 if its affinity fell |
| `human.declined` | the one refused | sociability -0.02 |
| `structure.built` | builder | patience +0.05, diligence +0.03 |
| `human.found_empty` | self | patience -0.02 |
| `human.discovered` water or shelter | self | curiosity +0.02 |
| `human.born` | both parents | caution +0.04 |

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

Balance gate: 20 seeds x 43,200 ticks, `normal` and `hard`, off against on.

| Measure | Pass |
|---|---|
| Hunger and thirst deaths | No more than off, plus 2 in total per preset |
| Births, and alive at end | At least 90% of off |
| Facts held back | At most 1.5x off |
| Adults with a shift of 0.1 or more | 25 to 60% |
| Adults with any trait beyond 0.15 | Under 10% |
| Spread between same-archetype humans | Larger than off |

A prototype outside the repo (8 seeds, children inheriting current values) showed modest effect and no clear survival harm, with facts held back at about 1.5x and `normal` births at 88% of off. Re-measure on the real code.
