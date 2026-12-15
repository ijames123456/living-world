# T-006b Plan: Priority Rules, Utility AI and Survival Actions

Gate: YELLOW. The owner approved the T-006 plan and its balance defaults (D-030 to D-033) on 2026-12-15. Implementation of T-006b starts when the owner says so. Commit only when asked.

## Where the code stands (T-006a, commit `bef1d10`)

- Tick order in `engine/tick.ts`: needs, perception, memory, decision, action. T-006b adds `resources` after `action` (D-018).
- `ai/decide.ts` returns only `explore` activities. It receives `DecisionInput`, never `WorldState` (D-016). `rng` is `world.rng`.
- `human/activity.ts` has `kind: 'idle' | 'explore'`, `target`, `seeking`, `path`, `moveProgress`, `startedTick`.
- Memory holds seen `tiles`, `places` (food, shelter), `humans`, and `experiences` (only `discovered`, cap 20).
- `ai/explore.ts` scores frontiers by steps, home pull (`caution - curiosity`), noise and `exploreGain` (unseen tiles revealed).
- There is no explore time limit. The planned 40-tick retarget was removed because humans dithered between far targets. Do not reintroduce it.
- Paths use breadth-first search (`shared/utils/grid.ts`) over remembered grass only.
- Measured over 100 seeds: every human sees water by tick 456 (median 102).

## Scope

Add Gather Food, Eat, Drink Water, Rest, priority rules, Utility AI, food regrowth, and the activity and inventory in the Inspector. Socialize is T-007; World Status and Event Log come later.

## Data changes

- `Activity`: kinds `idle | explore | gather | eat | drink | rest`; add `targetId`, `workTicks`, `reason: 'priority' | 'utility'`.
- `FoodNode`: add `regrowProgress`.
- Experiences: add `ate`, `drank`, `found_empty`, with optional `placeId`.
- `SimEvent`: add events for eating, drinking, resting and finding a bush empty.
- `engine/systems/resources.ts`: regrowth.
- `ai/priority.ts`, `ai/utility.ts`.
- Rendering: a separate food layer, redrawn as bushes change, dimmed when empty.
- Water is not a place entry. A drinking spot is any remembered grass tile next to remembered water (D-023).
- The action system may read world truth. Arriving at an empty bush fails the action and records `found_empty` with `lastKnownAmount = 0`.

## Numbers (all in config, D-033)

| Item | Value |
|---|---|
| Drink | +10 thirst per tick next to water, until 98 or more |
| Gather | 1 unit per 3 ticks, until inventory is full (5) or the bush is empty |
| Eat | 1 unit = +30 hunger, 2 ticks per unit, until hunger 90 or more, or no food |
| Rest | +0.25 energy per tick in the shelter, +0.15 elsewhere; ends at 95 |
| Food regrowth | +1 unit per bush every 360 ticks while below capacity 5 |
| Empty bush | worth checking again 720 ticks after it was last seen |

## Priority rules (need below 20)

Run before utility. With several critical needs, handle the lowest first. Interrupt the current activity only if it does not already serve that need.

1. Thirst: go to the nearest remembered drinking spot; if none is known, explore.
2. Hunger: eat from inventory; else gather from the nearest bush believed to have food; else explore.
3. Energy: rest in the shelter if the path is 25 steps or fewer; else rest on the spot.

## Utility (when no priority rule fires)

`u(n) = (1 - n/100)^2`, `dist = 0.004 * pathSteps`, `noise = ±0.02` from `rng`.

| Action | Score |
|---|---|
| Drink | `u(thirst) - dist`; 0 if no water is known |
| Eat | `1.1 * u(hunger)`; only with food in inventory |
| Gather | `max(u(hunger), 0.3 * diligence * (1 - inv/5)) * (0.8 + 0.4 * diligence) - dist`; 0 if no bush is believed to have food |
| Rest | `u(energy) * (shelter known ? 1 : 0.6) * (0.8 + 0.4 * caution) * (thirst and hunger above 40 ? 1 : 0.3) - dist` |
| Explore | `0.15 + 0.35 * curiosity`, plus 0.3 if water or food is still unknown; times 0.3 once the reachable map is fully known |

An activity runs until it is done or has failed, except for priority interrupts.

## Social need

It keeps draining with no rule, no utility entry and no effect (D-032).

## Tests and acceptance criteria

- Critical thirst with known water leads to drinking; without known water, to exploring.
- Over 20 seeds × 3000 ticks, no activity targets a place or tile missing from that human's memory.
- A bush emptied out of sight: the trip fails, memory updates, the next pick differs.
- Regrowth is +1 per 360 ticks and never exceeds capacity.
- The explorer spends more ticks exploring than the settler; the settler holds more food on average.
- Long run, 20 seeds × 10 000 ticks: hunger and thirst never reach 0; hunger or thirst is critical under 5% of ticks and energy under 10%; all needs stay in 0..100.
- Determinism and serialization tests still pass.
- `typecheck`, `lint`, `test`, `build`, and a browser check.

## Risks

- The numbers were only estimated. Tune in config after the long-run test and report any change.
- Food is plentiful, so scarcity may rarely be felt.
- A hungry human far from known food slows to 0.5× and loses energy faster; the long run measures this.
- The UI snapshot is copied every tick; this is fine for three humans.
