# V2 Design: Population, Birth, Aging, Death and Wolves

Status: **Approved by the owner (D-081), with all recommendations in section 17. Implemented in steps C0 to D; measured results are in sections 12 and 15. M9 passed; tag `v2.2` (D-090).** Theme 3 of V2 (`v2.2`, D-051). It changes a confirmed decision (D-008 "no death"), adds wolves to the D-051 scope, changes the save format and touches simulation, app, UI and rendering. Task T-043.

Markers: **[verified]** = checked in code on `main` at `6eea399` (clean tree). **[unverified]** = assumption, estimate or result not checked in code or by a run. Measurements in section 2 were run by the owner's agent on `6eea399`; they are quoted, not re-run for this document.

Replaces the stub of T-035. The owner's requirements and the approved plan (chat) are written here as recommendations; where this design departs from that plan, section 18 says so and why.

## 0. Prerequisites

| # | Item | State |
|---|---|---|
| P1 | `feat/shelter-object` (T-042, D-080, solid shelters, one human per work tile; `SAVE_SCHEMA` 15). | Merged (PR #47). Wolves and shelters interact: a human inside a solid shelter is hidden. |
| P2 | `fix/find-water-early` (`ai.searchWaterBelow`). | Closed by the owner, not merged. The early thirst deaths of section 2.1 are not addressed by it. |
| P3 | Ids. | This design takes T-043 and decision D-081. |
| P4 | Repeat the Phase A measurements (section 2) on `main` after PR #47. | Done in C0 (section 2.3). |

## 1. Requirements and assumptions

### 1.1 Requirements

| # | Requirement |
|---|---|
| R1 | Every human has a sex, `male` or `female`, not tied to the archetype. |
| R2 | A child is born only to a male-female pair whose affinity is high on both sides. Affinity is directed and stored per human (`Memory.humans[id].affinity`) [verified: `memory/memory.ts:24-35`]. |
| R3 | Humans age and die of old age, starvation, dehydration or wolves. A health value (HP) drains while hunger or thirst is at 0, wolves damage it, and it regenerates while fed. |
| R4 | The dead leave `world.humans`. A compact life record (parents, birth, death, cause) is kept. |
| R5 | Wolves attack only humans resting outdoors and cannot enter shelters. |
| R6 | The Creator can add and remove humans (deferred to `v2.2` by D-078, its Q2). The Inspector shows sex, age and HP. |
| R7 | `v2.2` is New Game only. With the feature off (default config, old saves; a `?seed=` world is a New Game world, so it has the feature on) there is no extra random draw and every golden hash is unchanged. |
| R8 | Old saves load and are upgraded (next free schema, section 8). |
| R9 | No reference to a dead human may crash the simulation, the store or the UI (section 6). |
| R10 | The knowledge boundary holds: decisions read only `DecisionInput` [verified: `ai/decide.ts:15-29`]. A child inherits traits, never knowledge. |

### 1.2 Assumptions

| # | Assumption |
|---|---|
| A1 | 1 tick = 1 simulated minute, 1 440 ticks = 1 day [verified: `ui/time.ts:1-5`]. 1x = 1 tick per real second, max 256x, at most 256 ticks per frame [verified: `app/SimulationClock.ts:1-10`]. |
| A2 | Names are letters (numbers before D-089) and colours come from the index (`letterName(i + 1)`, `humanColour(i)`), archetype is `ARCHETYPES[i % 6]`, ids come from `world.nextId` as `human-N` [verified: `human/createHumans.ts:79-86`, `engine/createWorld.ts:101`, `135`]. The archetype is only a label: no simulation code reads it [verified: grep, used only in `HumanInspector.tsx:126`]. |
| A3 | Random streams are separate by label (`deriveSeed(seed, label)`); deer have their own `world.animalRng` and ids `deer-N` [verified: `shared/rng/rng.ts:38-45`, `world/animals.ts:10-24`]. |
| A4 | Code that follows another human already survives a missing one: conversation, invitation, chase and food sharing fall back to idle [verified: `social/conversation.ts:66-67`, `86-89`, `152-155`; `social/sharing.ts:15-19`; `engine/systems/decision.ts:41-42`]. `interruptConversation` ends a running conversation as interrupted, with the normal `human.conversed` event [verified: `conversation.ts:188-201`]. |
| A5 | The decision phase reads `percepts.get(id)!` for every human [verified: `systems/decision.ts:15`]. A human added between perception and decision would crash it. |
| A6 | A human rests outdoors when its `rest` activity is under way (`workTicks` > 0) with `targetId` null [verified: `systems/action.ts:203-204`]. Corrected in C4 PR 2: `targetId` null alone also matches a rest on its first tick, which may still get into a shelter, and a human inside a solid shelter stands on the entry tile, so the rule is judged by the activity, never by the position (`restsOutdoors`, `world/workSpots.ts`, shared with `holdsSpot`). Shelter occupancy counts the humans in `world.humans` [verified: `action.ts:219-225`], so a removed human frees its place. |
| A7 | `buildAnchors` returns null (no wish to build) when the human knows a shelter, none of the known shelters is believed full, or none within `maxShelterSteps` is reachable and full [verified: `ai/targets.ts:220-241`]. A human whose only known shelters are far away rests outdoors and never builds (DANGEROUS_ANIMALS F2). |
| A8 | `Memory.tiles` is a `(Tile \| null)[]` of `mapSize²` = 65 536 entries per human, created at birth [verified: `memory/memory.ts:60`, `103-110`; `createHumans.ts:100`]. The IndexedDB save stores the world object itself; export is gzipped JSON [verified: `app/saveGame.ts:78-81`, `139-141`]. |
| A9 | The scene destroys the sprite of a human that is gone and creates one for a new id on sight; a human with no previous position is drawn at its position [verified: `rendering/scenes/WorldScene.ts:297-325`]. |
| A10 | Event Log names come from the live humans only; an unknown id is shown raw [verified: `ui/EventLog.tsx:68-70`]. `getHeard` and `getRelationships` fall back to the raw id too [verified: `simulation/selectors.ts:69`, `92`]. |
| A11 | `mergeConfig` merges saved values over `DEFAULT_CONFIG`; an optional key absent from both stays absent [verified: `saveGame.ts:204-218`]. `solidShelters` (PR #47) uses this pattern for an "absent means off" flag. |
| A12 | The New Game golden hash builds its config with `toSimConfig(normalizeOptions({ seed }))` [verified: `tests/simulation/golden.test.ts:94`]. Anything `v2.2` turns on in New Game changes that hash. |
| A13 | `restoreWorld` probes a loaded world with three ticks and a snapshot (`runsCleanly`) [verified: `saveGame.ts:285-297`]. |

## 2. Measurements (Phase A)

Run on `main` `6eea399`, New Game presets, headless Node. Must be repeated after P1 and P2 (P4).

### 2.1 Behaviour: 6 humans, 20 seeds x 10 000 ticks (120 humans per preset)

| Metric | `normal` | `hard` |
|---|---|---|
| Humans whose hunger reached 0 | 4, longest streak 266 ticks | 23, longest 2 193 (2 humans >= 1 440) |
| Humans whose thirst reached 0 | 5, longest 387 | 28, longest 2 039 (12 humans >= 720) |
| Simulated HP rule (section 3.4 values, no wolves) | 0 deaths; 1 human below HP 50 | 13 deaths of 120, in 6 of 20 seeds; 10 of them between tick 1 429 and 1 650 |
| Affinity per unordered pair, min of both directions, tick 10 000 (300 pairs): median, p90, max | 4, 17, 40 | 4, 16, 32 |
| Share of pairs >= 10 / >= 20 / >= 30 / >= 40 | 25% / 7.3% / 1.3% / 0.3% | 25% / 5% / 0.3% / 0% |
| Seeds with a pair >= 10 (median first tick) | 20/20 (3 600 to 4 000) | 20/20 |
| Seeds with a pair >= 20 (median first tick) | 16/20 (~9 000) | 14/20 (~9 000) |
| Seeds with a pair >= 40 | 1/20 | 0/20 |
| Outdoor rest, share of all ticks per human: median, max | 29%, 42% | 32%, 42% |
| In-shelter rest, median share | 8% | 5% |
| Humans never sheltered in the run | 6/120 | 11/120 |
| Mean shelters per world | 1.6 | 1.25 |

Readings:
- The `hard` deaths cluster at about day 1, which looks like the first search for water. `fix/find-water-early` targets that case [unverified link].
- A birth threshold of 40 would almost never fire. About 15 is recommended (not measured exactly at 15; between the p90 of 16 to 17 and the 25% share at 10). Only opposite-sex pairs count, so with 3 men and 3 women 9 of the 15 pairs are candidates.
- Humans rest outdoors about a third of the time, so wolves will find targets often (section 12).

### 2.2 Cost: `normal` preset, one seed, tick 4 000, `humanCount` set directly (the New Game screen clamps to 30)

| Humans | Mean tick | p99 tick | Save JSON | `JSON.stringify` |
|---|---|---|---|---|
| 30 | 17 ms | 39 ms | 12.8 MB | 37 ms |
| 60 | 34 ms | 65 ms | 25.3 MB | 77 ms |
| 100 | 56 ms | 99 ms | 42.3 MB | 127 ms |

Noisy machine, one seed. `Memory` is about 97% of the save. That fits A8: 65 536 entries of `null` or a tile name per human, about 400 KB of JSON each [verified structure; per-human size inferred from the totals].

Consequences:
- At 60 humans the world runs about 30 ticks per second, so the top speeds (64x to 256x) cannot be reached. One lifespan (30 days, 43 200 ticks) takes about 24 minutes of compute.
- A multi-generation acceptance run (about 144 000 ticks, 20 seeds) at 60 humans is about 80 minutes per seed, 27 hours serial [unverified extrapolation].

### 2.3 C0 results (`main` after PR #47)

Before the C0 changes, same method as 2.2:

| Humans | Mean tick | p99 tick | Save JSON | Save JSON, encoded |
|---|---|---|---|---|
| 30 | 15.4 ms | 34.8 ms | 12.8 MB | 1.2 MB |
| 60 | 27.9 ms | 55.9 ms | 25.2 MB | 2.1 MB |
| 100 | 51.7 ms | 94.7 ms | 42.4 MB | 3.6 MB |

- Save: the targets of section 9 are met (`Memory.tiles` run-length encoded at the save boundary, `SAVE_SCHEMA` 16).
- Tick time: the targets are **not** met. A 60-human profile puts 92% of the time in `decisionSystem`, mostly frontier scoring and path search. H2 and H3 were not significant.
- Tried and dropped, because a paired run (all variants in one process, alternating each tick) showed them slower: per-row prefix sums for unseen tiles (ratio 1.03 to 1.05 of base) and a rewritten `searchMatching` (1.06 to 1.08). Kept: an interior fast path in `besideValue` (0.95 to 0.96).
- Timing on the measuring machine varies by up to about 60% between runs, so compare versions only with a paired run.
- Result: the cap stays 30 (Q3).

### 2.4 Phase C4a results (`feat/v2.2-c4a`, flag `ai.buildWithoutReachableShelter`)

**Decision (owner):** the A7 fix moves to C4 PR 2 and is turned on there together with the wolf reaction (section 3.5), still bounded by `maxShelters`. *Amended at C4 PR 2 (owner Q2): the flag stays off in New Game; only a human alarmed by a wolf bite uses the A7 rule (sections 2.5, 3.5).* C4a keeps the flag, the `buildAnchors` code (birthplace anchor), its tests and the two balance harnesses as a tested option that is off everywhere: `toSimConfig` does not set it, so New Game, the default config, V1 and the golden hashes are those of `d299563`. Final result of C4a: two measurement rounds, both failed (below). Round 1 anchored at `self.position` and failed "outdoor rest halved"; round 2 anchored at the birthplace and failed "outdoor rest -20% (proposed)" and "births >= 90%". The world-wide `maxShelters` (5) caps how much outdoor rest any build rule can remove.

Round 1, anchor `self.position`:

New Game config from `toSimConfig` (population on, no wolves) with the flag set by the harness, 20 seeds (0 to 19) x 43 200 ticks per cell, the same seeds with the flag off (deleted from the config) and on. Harness `tests/balance/shelterRest.balance.ts`, 10 processes at once, off and on interleaved. Rest ticks count from the second rest tick (as `occupantsOf`).

| Metric | `normal` off | `normal` on | `hard` off | `hard` on | Pass criterion | Result |
|---|---|---|---|---|---|---|
| Outdoor share of rest ticks | 43.1% | 42.6% | 51.9% | 46.8% | Drops by at least half | **Fail** (-1% and -10%) |
| Outdoor / in-shelter rest, share of all human ticks | 15.5% / 20.5% | 15.4% / 20.7% | 19.0% / 17.6% | 17.0% / 19.3% | (reported) | |
| Humans ever / never rested in a shelter | 375 / 16 | 263 / 4 | 343 / 28 | 274 / 21 | (reported) | |
| Hunger + thirst deaths | 0 + 0 | 0 + 0 | 0 + 15 | 0 + 12 | Do not rise | Pass |
| Old-age deaths; alive at the end | 121; 254 | 120; 143 | 108; 220 | 110; 152 | (reported) | |
| Shelters per world at the end (mean); most at any tick | 3.75; 5 | 5.0; 5 | 3.45; 5 | 5.0; 5 | Never above `maxShelters` (5) | Pass |
| Shelters built; wood chopped; wood spent | 75; 462; 225 | 100; 984; 300 | 69; 420; 207 | 100; 978; 300 | (reported) | |
| Mean tick time | 8.14 ms | 5.33 ms | 3.64 ms | 3.11 ms | Rises by no more than 5% | Pass, but confounded (fewer humans) |
| Tick time per living human | 774 us | 677 us | 394 us | 404 us (+2.6%) | (reported) | |

Readings:
- Every world with the flag on reaches `maxShelters` (5 shelters, 15 places), and from then on nobody can build. Outdoor rest stays because the world-wide cap binds, not because humans fail to want a shelter: humans who never rested in a shelter fall from 16 to 4 (`normal`) and 28 to 21 (`hard`).
- With the flag on there are fewer births (humans ever 375 to 263, 343 to 274). This affects M3 and M5. Diagnosis below.
- The tick time drop comes from the smaller population; per living human `hard` is 2.6% slower.
- M1: default and V1 golden hashes unchanged; the New Game golden test deletes the flag and keeps its hashes. M2: default `npm run balance:fast` `BALANCE_OUT` byte-identical to base `d299563`. Both pass.
- Per the C4a rule a failed criterion stops the step: no value was tuned. The owner decides the next move.

#### C4a birth diagnosis

Same seeds, ticks and configs; harness `tests/balance/births.balance.ts` (`BALANCE_BIRTHS=1`), which reads the B1 to B7 rules of `human/birth.ts` from outside. Births match the run above exactly. A fond pair is an adult woman and an adult man, not kin, each with affinity >= `birthAffinity` (15) for the other. Clause shares are per living-human tick, each clause counted on its own.

| Metric | `normal` off | `normal` on | `hard` off | `hard` on |
|---|---|---|---|---|
| Births (20 seeds); median per seed | 255; 12 | 143; 8 | 223; 10.5 | 154; 8 |
| `isReady` fails: child / cooldown / in shelter / critical | 19.2 / 21.5 / 20.8 / 0.0% | 14.6 / 16.0 / 20.9 / 0.0% | 18.9 / 21.8 / 17.9 / 0.8% | 15.7 / 17.5 / 19.5 / 0.5% |
| Humans per tick blocked only by resting in a shelter | 1.34 (12.7%) | 1.17 (14.8%) | 1.00 (10.9%) | 1.04 (13.5%) |
| Pairs ever fond | 111 | 80 | 96 | 85 |
| Fond pair ticks | 1 309 685 | 826 573 | 1 273 451 | 868 739 |
| Mean distance of a fond pair (tiles) | 34.0 | 51.1 | 51.2 | 72.2 |
| Fond pair ticks within `birthDistance` (2) | 68 100 (5.2%) | 38 000 (4.6%) | 52 200 (4.1%) | 29 500 (3.4%) |
| Births per 1 000 near fond-pair ticks | 3.7 | 3.8 | 4.3 | 5.2 |
| Of near fond-pair ticks: a partner in cooldown / in a shelter | 97.7 / 69.4% | 96.0 / 62.6% | 98.6 / 65.5% | 93.2 / 65.8% |
| Fond pairs that never rested in the same shelter at once | 3 of 111 (2.7%) | 8 of 80 (10%) | 3 of 96 (3.1%) | 10 of 85 (11.8%) |
| Ticks at `maxPopulation` | 0 | 0 | 0 | 0 |

Readings:
- Rest in a shelter is not the cause: the "in shelter" clause fails as often with the flag on as off, and fewer humans per tick are blocked by it alone.
- The cause is time together: fond pairs spend 43 to 44% fewer ticks within `birthDistance`. Births per near tick do not fall, so births fall with near time. Near time falls because there are fewer fond pairs (-28% `normal`, -11% `hard`) and they are about 1.5 times as far apart.
- Mechanism [strongly indicated, not isolated]: a human builds where it stands, so shelters spread out and partners live apart: fond pairs that never share a shelter rise from about 3% to 10 to 12%. Fewer births also mean fewer adults later, which lowers the pair counts further (compounding).
- Near fond pairs are almost always in cooldown (93 to 99%): a couple that has had a child stays together, so the limit is forming and meeting new pairs, not the cooldown.

#### Round 2: C4a with the birthplace anchor (owner option 1)

With the flag on and no known shelter near enough, the anchor is now `memory.origin ?? self.position` (D-066) instead of `self.position`, in both paths. Flag off is unchanged. Pass criteria, set before measuring (same seeds, ticks and configs):

| # | Criterion |
|---|---|
| 1 | Outdoor share of rest falls by at least 20% relative to flag off, `normal` and `hard` (**proposed**: the owner has not confirmed 20%; the earlier "half" is retired because `maxShelters` 5 makes it unreachable) |
| 2 | Births with the flag on are at least 90% of births with it off, `normal` and `hard`, summed over 20 seeds |
| 3 | Hunger and thirst deaths do not rise |
| 4 | Shelters never exceed `maxShelters` |
| 5 | Tick time per living human rises by no more than 5% |
| 6 | M1 and M2 unchanged: default and V1 golden hashes, default `BALANCE_OUT` byte-identical |

Results (flag off reproduced the earlier off run exactly; the on cells are new):

| Metric | `normal` off | `normal` on | `hard` off | `hard` on | Criterion | Result |
|---|---|---|---|---|---|---|
| Outdoor share of rest ticks | 43.1% | 41.4% (-3.9% rel.) | 51.9% | 49.6% (-4.5% rel.) | 1: at least -20% rel. | **Fail** |
| Births (20 seeds) | 255 | 214 (84%) | 223 | 175 (78%) | 2: at least 90% | **Fail** |
| Hunger + thirst deaths | 0 + 0 | 0 + 0 | 0 + 15 | 0 + 14 | 3: do not rise | Pass |
| Most shelters at any tick (max 5); mean at the end | 5; 3.75 | 5; 5.0 | 5; 3.45 | 5; 4.8 | 4: never above 5 | Pass |
| Tick time per living human | 456 us | 427 us (-6.4%) | 439 us | 440 us (+0.3%) | 5: at most +5% | Pass |
| M1 golden; M2 default `BALANCE_OUT` | | | | | 6: unchanged | Pass (golden tests green; `BALANCE_OUT` byte-identical to `d299563`) |
| Mean fond-pair distance (tiles) | 34.0 | 33.2 | 51.2 | 48.1 | (reported) | |
| Fond pairs that never rest in the same shelter | 2.7% | 9.4% | 3.1% | 9.7% | (reported) | |
| Pairs ever fond; fond pair ticks within 2 tiles | 111; 68 100 | 106; 43 200 | 96; 52 200 | 93; 33 300 | (reported) | |
| Humans never rested in a shelter (of all ever) | 16 of 375 | 13 of 334 | 28 of 343 | 24 of 295 | (reported) | |
| Shelters built; wood chopped | 75; 462 | 100; 756 | 69; 420 | 96; 675 | (reported) | |

Readings:
- The birthplace anchor brings fond pairs back to the flag-off distance and almost as many pairs form, but births are still 16 to 22% lower: near time within 2 tiles is still about 37% lower, and pairs that never share a shelter stay at about 10%. Distance alone does not explain it [cause not isolated].
- Outdoor rest falls only about 4%: the world reaches `maxShelters` either way.
- Criteria 1 and 2 fail, so the step stops here: nothing was tuned and no other anchor was tried.

### 2.5 C4 PR 2 results (`feat/v2.2-c4b`, wolves on in New Game)

Wolves (section 3.5) and the alarmed-human reaction, owner answers Q1 to Q6 of the C4 PR 2 plan: the reaction reads `life.lastAttackedTick` (not the capped `attacked` experience); the C4a flag stays off in New Game and only an alarmed human uses the A7 rule and the doubled shelter reach; a wolf does one thing per move (bite, chase step or random step), adjacency is 4-neighbour, sense radius Manhattan 6, spawn distance wrap-aware Chebyshev 30; `SAVE_SCHEMA` 19. `toSimConfig` sets `config.wolves` (`WOLF_CONFIG`), so every New Game world and every `?seed=` world (`app/App.tsx`) has wolves.

Criteria fixed before measuring. Harness `tests/balance/wolves.balance.ts` (`BALANCE_WOLVES=1`): seeds 0 to 4 x 43 200 ticks per preset, the same seed with wolves on and off (deleted from the config) in one process, alternating tick by tick. The wolf-on world runs the systems of `tick()` one by one so that `wolfSystem` can be timed alone (a test in the harness proves the same world as `tick()`).

| Criterion | Measured | Result |
|---|---|---|
| M1: default, V1 and the 4 older New Game golden hashes unchanged (only the deletes in `joinedRunHash`) | Golden tests green after every step | Pass |
| M2: default `balance:fast` `BALANCE_OUT` and the `BALANCE_PRESET=normal BALANCE_POPULATION_OFF=1` run byte-identical to `5229ad7` | Identical after steps 3, 5 and 6b | Pass |
| M7 smoke `normal`: no crash | 5 of 5 seeds ran 43 200 ticks | Pass |
| M7 smoke `normal`: at least 1 bite in at least 3 of 5 seeds | Bites per seed 4, 7, 5, 10, 2 (5 of 5) | Pass |
| M7 smoke `normal`: hunger + thirst deaths stay 0 | 0 + 0 (off: 0 + 0) | Pass |
| Tick time per living human (total ms / total human ticks, paired) at most +5% | `normal` 407 us on vs 416 us off (x0.978); `hard` 389 vs 398 us (x0.980) | Pass (see readings) |
| `wolfSystem` alone under 2% of the tick | 0.24% (`normal`), 0.31% (`hard`) | Pass |

Reported, not gated:

| Metric | `normal` on | `normal` off | `hard` on | `hard` off |
|---|---|---|---|---|
| Bites (humans bitten) | 28 (23) | | 25 (21) | |
| Deaths: old age / hunger / thirst / wolf | 30 / 0 / 0 / 0 | 30 / 0 / 0 / 0 | 28 / 0 / 4 / 0 | 28 / 0 / 2 / 0 |
| Wolf share of deaths | 0% | | 0% | |
| Births (5 seeds) | 75 | 72 | 47 | 51 |
| Humans ever; alive at the end | 105; 75 | 102; 72 | 77; 45 | 81; 51 |
| Rests begun into a shelter only the alarmed reach allows (humans) | 1 (1) | | 2 (2) | |
| Build plans begun only because of the alarm (humans); shelters they finished | 24 (12); 7 | | 23 (11); 7 | |
| Shelters built in all | 22 | | 19 | |

Readings:
- Wolves bite but do not kill within 30 days: no seed has a wolf death, so the original M7 band (5 to 30% of deaths) was not reached. Step D measured it and amended M7 (sections 12 and 15).
- Alarm effects are counted from outside, with no new code in `src/simulation`: before each tick, for each alarmed tired human, `restPlan` and `buildAnchors` are asked with and without `attackedTick`; both read only memory and config, not percepts. A plan counts when the human begins it on that tick and only the alarmed answer allows it. The answers are taken before `needsSystem` drains energy for the tick, so a human crossing `buildBelowEnergy` on that very tick may be missed [small, not measured].
- The doubled shelter reach almost never matters (1 and 2 rests): an alarmed human rarely knows a shelter 26 to 50 steps away that it would not reach otherwise. Most of the reaction is building (12 and 11 humans).
- Tick time: the worlds diverge after the first bite, so per-seed ratios spread widely (`normal` x0.63 to x1.08, `hard` x0.84 to x1.09) because the populations and their states differ, not because of wolf code. The pooled ratio is the criterion; the direct cost of wolves is the `wolfSystem` share (about 0.3%).
- Births: +4% `normal`, -8% `hard` over 5 seeds; too few seeds to separate from noise.
- Wolves and humans may share a tile (as deer and humans do): work tiles (`WorkSpots`) count only humans, so this changes nothing there. One gap found: the Creator `place_food` check for a solid bush (`someone_there`, `engine/commands.ts`) looks at humans and deer, not wolves, so the Creator can put a bush under a wolf; the wolf steps off on its next move (the bush ring is grass), but it stands on a `bush` tile until then. Left for PR 3 (scope).

## 3. Rules

### 3.1 Sex

- `male` or `female`, fixed at birth.
- Founders: a balanced list (half and half; with an odd count the extra one is drawn) shuffled with the population stream (section 7). Sex is therefore independent of the archetype, which is `i % 6` (A2). Using `i % 2` would make every explorer, social and caretaker male.
- Children: 50/50 from the population stream.

### 3.2 Age

| Value | Recommendation |
|---|---|
| Adult at | 5 days (7 200 ticks) |
| Lifespan | 30 days +/- 5, uniform, drawn at birth (36 000 to 50 400 ticks) |
| Founders' age at tick 0 | Adult: 5 days plus 0 to 5 days, drawn (Q5). So all founders can have children at once and die between day 15 and 35. |

Age is `tick - bornTick`; founders get a negative `bornTick`. Death of old age when `tick >= bornTick + lifespan`.

### 3.3 Birth

A birth happens at the end of a tick (section 5) for a pair that meets every condition:

| # | Condition |
|---|---|
| B1 | One male, one female, both adult. |
| B2 | Affinity of each towards the other >= `birthAffinity` (15, Q2). Read from each side's own memory (R2). |
| B3 | Near each other: Manhattan distance <= 2. Neither rests inside a shelter. |
| B4 | Neither has hunger or thirst critical (`status.critical`) [verified field: `engine/types.ts:82`]. |
| B5 | Neither had a child in the last 3 days (`birthCooldownTicks` 4 320), checked on both, so one man cannot father every child. |
| B6 | Live population < `maxPopulation` (Q3). |
| B7 | Not kin: not parent and child, not grandparent and grandchild (added by the owner at C2, because a founder can outlive its grandchild's adulthood), and not siblings or half-siblings (any shared parent). Founders have no parents. |

No permanent couples, no pregnancy, no chance roll: an eligible pair has a child at once. Pace comes from B2 and B5. Pairs are scanned in id order (woman, then man), and each human takes part in at most one birth per tick.

The child:
- Appears on the first grass neighbour of the mother (`neighbors4` order) that is not inside a shelter and not a solid shelter's entry tile; failing that, on the mother's tile. No draw.
- Id `human-<nextId>`; name from the next number as letters A..Z, AA.. (`population.nextNumber`, founders take 1..n, D-089); colour `humanColour(number - 1)`. Names and colours stay unique (A2).
- Traits: per trait, the parents' mean plus uniform noise in +/- 0.1, clamped to 0..1, drawn in the fixed order of `Traits`.
- Archetype label: the archetype whose base traits are nearest to the child's (no draw; Q15).
- Needs all 100, empty inventory, empty memory except `origin` = birth tile (birthplace is home, D-066). No knowledge (R10).
- Generation: max of the parents' generations + 1; founders are generation 1.
- Parent bond: each parent and the child start with affinity +10 towards each other (Q6). This is a relationship, not world knowledge, and kin are excluded from B7 anyway.
- Can do everything a founder does, except have children before adulthood.

### 3.4 HP and death

| Value | Recommendation |
|---|---|
| HP | 0..100, starts at 100 |
| Drain while hunger is 0 | 100 / 1 440 per tick (empty in 1 day) |
| Drain while thirst is 0 | 100 / 720 per tick (empty in 12 hours); both at 0: 8 hours |
| Regeneration | 100 / 4 320 per tick (full in 3 days) while neither hunger nor thirst is 0 |
| Wolf hit | -30 |
| Death | HP <= 0, or old age |

The regeneration condition is the one used in Phase A ("neither is 0"). Full regeneration in 1 day made wolves almost unable to kill (owner's finding). HP changes nothing else in v2.2: no slowdown and no healing behaviour.

Cause of death: `old_age`; otherwise the source of the last HP loss, `hunger`, `thirst` or `wolf`; `removed` for the Creator. When hunger and thirst are both 0 on the killing tick, `thirst` (the faster drain).

### 3.5 Wolves

Based on `DANGEROUS_ANIMALS.md`, with death allowed now.

| Rule | Recommendation |
|---|---|
| Number | 6 (measure 6 and 12 in step D; Q8) |
| Placement | Reachable grass outside shelters and bushes, at least 30 tiles (Chebyshev, across joined edges) from every spawn point, from the wolf stream; with too little room fewer wolves, even none |
| Movement | One action every 2 ticks: bite a 4-adjacent human resting outdoors, else one step towards the nearest such human within 6 orthogonal steps (Manhattan, across joined edges; ties to the smaller human id; the neighbour in `neighbors4` order that most reduces the distance; no draw), else a random step on grass outside shelters (as deer [verified: `systems/animals.ts:16-18`], from the wolf stream). With solid shelters their tiles are not grass, so wolves cannot enter. A wolf on the human's own tile steps off it, then bites on its next move. |
| Target | Only humans resting outdoors (A6). Humans inside a shelter are safe. |
| Attack | When adjacent: HP -30, the rest ends (idle), event `human.attacked`, experience `attacked`. |
| Repeat | The same human not again for 360 ticks; the wolf is sated for 720 ticks and walks at random (Q7, see section 12). |
| Reaction | A human attacked less than `wolves.alarmTicks` (1 440, one day) ago is alarmed: it accepts a longer walk to a shelter (`maxShelterSteps` x `alarmShelterStepsFactor`, 2) and builds when none is in reach (DANGEROUS_ANIMALS rule). Read from `life.lastAttackedTick` through `DecisionInput.attackedTick`, not from the `attacked` experience: experiences are capped at `experienceCapacity` (20, first in first out), so a busy human could lose the memory of a bite within the day (owner Q1, C4 PR 2). The experience is kept for the Inspector and the story only. |
| Not included | Humans seeing or fleeing wolves, fighting or hunting them, wolves hunting deer, wolf births. |
| Prerequisite | The `buildAnchors` fix: a human with no known shelter in reach may build, still bounded by `maxShelters` (A7). Built in C4a as the optional flag `ai.buildWithoutReachableShelter` (anchor `memory.origin ?? self.position`). Measured alone it failed its criteria (section 2.4), so the flag stays **off** in New Game (owner Q2, C4 PR 2): `toSimConfig` does not set it. Only an alarmed human uses the A7 rule: `buildAnchors` builds when `buildsWithoutReachableShelter(config) \|\| alarmed(input)`. |

Wolves live apart from deer (`world.wolves`, `world.wolfRng`, ids `wolf-N`), so hunting, which reads `percepts.animals`, never targets a wolf, and the deer stream does not move.

## 4. Data model

```ts
// engine/types.ts
export type Sex = 'male' | 'female'
export type DeathCause = 'old_age' | 'hunger' | 'thirst' | 'wolf' | 'removed'

export interface Life {
  sex: Sex
  /** Negative for founders who start older than 0. */
  bornTick: number
  lifespan: number
  hp: number
  generation: number
  motherId: string | null
  fatherId: string | null
  lastBirthTick: number | null
  /** Source of the last HP loss, for the cause of death. */
  lastHarm?: 'hunger' | 'thirst' | 'wolf'
  /** Last wolf attack, for the 360-tick rule. */
  lastAttackedTick?: number
}

export interface Human {
  // ...existing fields...
  /** Present only while `config.population` is on (v2.2). */
  life?: Life
}

/** Compact record of everyone ever born or created in a population world. */
export interface LifeRecord {
  id: string
  name: string
  sex: Sex
  colour: number
  archetype: Archetype
  generation: number
  motherId: string | null
  fatherId: string | null
  bornTick: number
  diedTick: number | null
  cause: DeathCause | null
}

export interface Population {
  nextNumber: number
  records: Record<string, LifeRecord>
  rng: RngState
}

export interface Wolf { id: string; pos: TilePos; satedUntil: number }

export interface WorldState {
  // ...existing fields...
  /** Absent unless `config.population` is on. */
  population?: Population
  /** Absent unless `config.wolves` is on. */
  wolves?: Record<string, Wolf>
  wolfRng?: RngState
}
```

Config: optional blocks, absent from `DEFAULT_CONFIG`, set by `toSimConfig` (A11):

```ts
population?: {
  adultAgeTicks: number          // 7 200
  lifespanTicks: number          // 43 200
  lifespanSpreadTicks: number    // 7 200
  founderExtraAgeTicks: number   // 7 200
  birthAffinity: number          // 15
  birthDistance: number          // 2
  birthCooldownTicks: number     // 4 320
  maxPopulation: number          // 30 first, then 60 (Q3)
  traitNoise: number             // 0.1
  parentChildAffinity: number    // 10
  hp: { hungerDrain: number; thirstDrain: number; regen: number; wolfDamage: number }
}
wolves?: {                       // WolfConfig, WOLF_CONFIG; needs population
  count: number                  // 6
  moveEveryTicks: number         // 2
  senseRadius: number            // 6 (Manhattan)
  minSpawnDistance: number       // 30 (Chebyshev, wrap-aware)
  humanCooldownTicks: number     // 360
  satedTicks: number             // 720
  alarmTicks: number             // 1 440
  alarmShelterStepsFactor: number // 2
}
ai.buildWithoutReachableShelter?: boolean  // C4a; off in New Game
```

Optional `life`, `population` and `wolves` follow the `animals?` pattern [verified: `engine/types.ts:201-204`]. An absent block means off, so the default config and old saves need no new keys and the default golden hashes need no new exclusion. `Experience` gains `attacked` and `child_born` (`withId` = child), so the Inspector can show them.

The record holds every human of the world, live or dead, so a name can always be found (section 6). About 200 characters each [unverified]: 1 000 humans about 200 KB.

## 5. Tick order and state transitions

```text
applyCommands, tick += 1                     (D-078)
needsSystem
lifeSystem (new)        HP drain/regen, old age; deaths
perception, memory, decision, action
birthSystem (new)       births of this tick
resources, animals
wolfSystem (new)        move, attack; deaths from wolves
```

- Deaths happen before perception or after action, and births after action, so no human appears or vanishes between perception and decision (A5). A newborn first perceives and decides on the next tick.
- One function `removeHuman(world, id, cause, events)` serves old age, HP, wolves and the Creator's `remove_human`.
- All systems iterate `listHumans` (id order) [verified: `selectors.ts:25-27`].

Human life states:

| From | Event | To |
|---|---|---|
| (none) | Founder made, Creator `add_human`, or birth | alive, child or adult |
| child | age reaches `adultAgeTicks` | adult (may have children) |
| alive | HP <= 0 or age reaches lifespan or `remove_human` | dead: removed from `world.humans`, record closed |

World states: `running` while at least one human lives; `extinct` when the last dies (event `world.extinct`, once). An extinct world keeps ticking (bushes regrow, wolves walk); the store pauses the clock and the UI says so (Q11). A Creator `add_human` leaves the extinct state.

## 6. Dangling references when a human dies

| Reference | Handling |
|---|---|
| Running conversation | `removeHuman` calls `interruptConversation` first, so the partner gets the normal interrupted `human.conversed` (A4). It draws from `world.rng` as today. |
| Partner in `socialize`, `converse`, `share_food` (`activity.targetId`) | Existing code goes idle (A4). |
| `mustCloseConversation` | Returns false for a missing partner (A4). |
| Declines held for the tick (`answers.ts`) | Keyed by id, outside the world, cleared each tick. No action. |
| Shelter occupancy | Counts only live humans (A6). |
| Wolf chasing the dead | Wolves pick a target each move; a missing id is ignored. |
| Others' `memory.humans[deadId]`, `heard[...].fromId` | Kept: people remember the dead. Partner choice reads percepts only, so nobody approaches them [verified: `ai/social.ts:57-75` builds candidates from `percepts.humans`]. No grief or death notice in v2.2. |
| Children's `motherId`, `fatherId` | Point into `population.records`. |
| Selectors `getHeard`, `getRelationships` (A10) | New `nameOf(world, id)`: live name, else record name, else id. |
| Store `previous` positions | Entries of removed ids are dropped after each run of ticks. |
| Inspector selection, follow | When the selected human dies, the store turns follow off and the Inspector shows the record (name, sex, age, cause, parents). |
| Event Log names (A10) | The snapshot carries names of records too. |
| Creator commands naming the dead | Rejected as `unknown_human` [verified: `engine/commands.ts:91`, `112`, `132`]. A replay rejects the same command at the same point, since deaths are deterministic. Earlier records stay in the log. |
| Dev world log (`worldLog.ts`) | Reads live humans only [verified: `app/worldLog.ts:76`, `84`]; the daily line gains live count, births and deaths. Death and birth events flow through the sinks as usual. |
| Rendering | The sprite of a gone id is destroyed (A9). |

## 7. Determinism

| Hazard | Handling |
|---|---|
| New random draws | Population stream `deriveSeed(seed, 'population')` in `world.population.rng`: founder sexes, founder ages, lifespans, child sex and trait noise. Wolf stream `deriveSeed(seed, 'wolves')` in `world.wolfRng`: placement and random steps. Neither touches `world.rng`, `animalRng` or `nextId`'s other users, except that child and Creator-added ids take `nextId` (as placed bushes do). |
| Feature off | No `population`, `wolves` or `life` keys, no stream created, systems return at once. No draw, golden hashes unchanged. |
| Order | Births: pairs in id order, fixed draw order per birth (sex, lifespan, then traits in `Traits` order). Deaths: id order. Wolves: id order, nearest target ties to the smaller human id. |
| Death in a conversation | Uses `endConversation` draws from `world.rng`, as `move_human` does (D-078). Part of world state, so replay stays exact. |
| Floats | HP drain and regen are fixed per tick; trait noise is rounded to 2 decimals. |
| Golden | Default and V1 hashes unchanged with no new exclusion (keys absent). The New Game golden changes when `toSimConfig` turns v2.2 on (A12): its test deletes `population`, `wolves` and the build flag from the config, so it proves the off path unchanged; a second New Game golden with v2.2 on is taken in step C4 and kept from then on. |

## 8. Save schema and size

`feat/shelter-object` takes 14 and 15 (P1). This design takes the next free schema per step that changes `WorldState` (C0 took 16 and solid bushes, D-082, took 17, C1 took 18; C2 and C3 needed none; C4 PR 2 takes 19 for wolves, one-way as before). Schema 19: `hasWolves` checks that `wolves` and `wolfRng` exist exactly when `config.wolves` does, each wolf keyed by its id on an integer tile of the map with a finite `satedUntil`; `isLife` accepts `lastAttackedTick` absent or finite. An older New Game save has no wolf config, so it loads and stays wolf-free.

| From | Upgrade |
|---|---|
| Older than 17 | Existing steps; then nothing: an old save has no `population` or `wolves` config, so the feature is off and no new key is needed (A11). |
| New step | Checks that `population` and `wolves`, when present, have the right shape and that every live human of a population world has `life`; drops the save otherwise. `runsCleanly` stays the last guard (A13). |

Size plan (prerequisite C0, Q13): encode `Memory.tiles` compactly at the save boundary only, one character per tile with run-length coding, decoded in `restoreWorld`. The running world keeps its array, so no simulation code changes. Uncompressed one character per tile is 64 KB per human, 3.9 MB for 60 humans, against about 400 KB per human today (section 2.2). Run-length coding should shrink it further [unverified]. It also applies to the IndexedDB record, which stores the object itself (A8). Records and wolves add little.

## 9. Performance plan

Candidates as written before profiling. C0 profiled them; results are in section 2.3:

| # | Candidate | Evidence |
|---|---|---|
| H1 | Path searches over the whole map in decisions: routes to water, food, shelters, frontiers, and up to 6 route searches for social partners | BFS buffers sized to `width * height` [verified: `ai/search.ts:31-50`]; `config.social.maxRouteSearches` 6 [verified: `config.ts:131`]. |
| H2 | `memory.tiles.includes('water')` when water is in view: a linear scan of up to 65 536 entries per human and tick | [verified: `memory/memory.ts:159-160`]. `tileStats` already counts water tiles [verified: `selectors.ts:41`], so it could replace the scan. |
| H3 | Perception filters every human, resource and deer for every human | [verified: `perception/perceive.ts:34-41`]. O(N²) in humans, small at 60 [unverified]. |

Step C0 profiles a 60-human run (`node --cpu-prof`), fixes the top items without changing behaviour (golden hashes and `BALANCE_OUT` identical), and adds the save encoding.

Targets on the Phase A machine, `normal`, tick 4 000:

| Metric | 30 humans | 60 humans |
|---|---|---|
| Mean tick | <= 10 ms | <= 17 ms (today's 30-human cost) |
| p99 tick | <= 25 ms | <= 40 ms |
| Save (encoded JSON) | <= 3 MB | <= 6 MB |

`maxPopulation` starts at 30 and rises to 60 only when the 60-human targets are met (Q3).

Time constants stay as approved (Q4). Tests use a small accelerated config (adult 100 ticks, lifespan 400 +/- 50, cooldown 50) to exercise every transition within 2 000 ticks. That proves mechanics, not balance: affinity grows on the normal clock. Balance runs use the real values, sharded with `npm run balance:fast` [verified: `tools/balance.mjs`, `package.json:13`].

## 10. Creator commands

| Command | Parameters | Effect | Valid when |
|---|---|---|---|
| `add_human` | `pos`, `sex`, `archetype` | New adult (age 5 days), lifespan 30 days, traits = the archetype's base values, needs 100, generation 1, no parents, `origin` = `pos`. No random draw, as the D-078 rule asks. | Population on; live count < `maxPopulation`; same tile rules as `move_human` (grass, base region). |
| `remove_human` | `humanId` | `removeHuman` with cause `removed`. | Population on; human exists. |

Both are recorded and replayed like the D-078 commands. Events `creator.human_added`, `creator.human_removed`.

## 11. UI and events

Sprites (C1): a female has long hair and a dress in her own shirt colour, over bare legs; a male and a human with no `life` keep the earlier picture. Rendering only.

| Event | Actors | Thai text |
|---|---|---|
| `human.born` | [child, mother, father] | `{C} เกิดแล้ว (แม่ {M}, พ่อ {F})` |
| `human.died` | [human], data `cause`, `ageDays` | `{A} เสียชีวิตเพราะ{CAUSE} อายุ {d} วัน` |
| `human.attacked` | [human], data `wolfId`, `hp` | `{A} ถูกหมาป่าโจมตี เหลือพลังชีวิต {hp}` |
| `world.extinct` | none | `ไม่มีผู้อยู่อาศัยเหลืออยู่แล้ว` |
| `creator.human_added` | [human] | `ผู้สร้างเพิ่ม {A} ที่ ({x}, {y})` |
| `creator.human_removed` | [human] | `ผู้สร้างนำ {A} ออกจากโลก` |

Labels: sex `ชาย`, `หญิง`; HP `พลังชีวิต`; causes `ชราภาพ`, `อดอาหาร`, `ขาดน้ำ`, `หมาป่า`, `ผู้สร้างนำออก`; wolf `หมาป่า`.

| Place | Change |
|---|---|
| Inspector | Sex, age in days, HP (`<meter>`, AGENTS rule S6819), generation, parents' names. A dead selected human shows its record. |
| World Status | Live count, births, deaths by cause, highest generation. |
| Creator panel | Tool "add human" (tile pick, sex and archetype choice); "remove human" for the selected human, with a confirm step. |
| New Game screen | Shows a note under 4 humans: few founders soon run out of non-kin partners (section 13). |
| Scene | Wolves drawn in code (D-072), like deer. |
| Extinct | Banner, clock paused by the store (Q11). |

## 12. Wolf lethality

Estimates [unverified], to be replaced by step D measurements.

- Encounters: 6 wolves on 65 536 tiles. A resting human is within 6 tiles of a given wolf about 0.2% of the time, about 1% for six. Over a 400-tick outdoor rest a random-walking wolf sweeps perhaps 1 000 tiles, so roughly 10% of humans meet a wolf per day, about 0.6 attacks a day in a 6-human world.
- One hit (-30) is regenerated in about 22 hours. A healthy human therefore dies of wolves only when hit about 4 times in 2 to 3 days.
- The danger is a wolf that stays. After a hit the human goes idle, is still tired, and rests outdoors again at once (DANGEROUS_ANIMALS risk). A wolf still within 6 tiles comes back as soon as the 360-tick rule allows: about 3 hits a night, death in one or two nights.
- With the 720-tick sated rule (Q7), one wolf hits a human at most about twice a day: -60 against +33 regenerated, so a human who keeps resting outdoors near one wolf dies in about 3 to 4 days, and shelter or moving saves it.
- Combined with hunger or thirst at 0, a single hit can kill. On `hard` this is the likely main wolf effect.

Conclusion (estimate): with the sated rule wolves are a real but slow danger, larger for the 5 to 9% of humans who never shelter.

### Step D measurements (`normal`, 43 200 ticks, `tests/balance/wolves.balance.ts`)

| Set | Seeds | Bites | Wolf deaths | All deaths | Births |
|---|---|---|---|---|---|
| Base: 6 wolves, damage 30 | 0 to 19 | 67 (18 of 20 seeds bitten) | 0 | 121 | 246 (wolves off: 255) |
| Damage 60 | 0 to 19 | 70 | 3 | 121 | 240 |
| Cooldown 120 and sated 240 | 0 to 9 | 73 | 0 | 61 | 119 |
| 12 wolves, damage 30 | 0 to 9 | 81 | 0 | 61 | 116 |
| 12 wolves, damage 60 | 0 to 9 | 70 | 1 | 61 | 115 |

Findings: more wolves, shorter cooldown and shorter sated time raise bites but not deaths. A hit of 30 HP regenerates, and an attacked human turns alarmed and goes to a shelter, so it is not bitten again. Damage 60 is the only lever that kills, and it reaches a wolf share of 2.5% over 20 seeds, below the original 5% band. Hunger and thirst deaths stay 0. Births with wolves are 2 to 6% below wolves off, within the noise of 10 seeds.

Decision (owner, step D): wolves stay a danger that rarely kills. The original M7 band (5 to 30% of deaths, one wolf death) is replaced by the bite-based criterion in section 15. No `WOLF_CONFIG` or damage value was changed. The alarm reaction is also measured: in the base run 27 of the 56 bitten humans planned an alarm shelter build and 1 rested at a far shelter. Unit proof is in `tests/human/alarmDecision.test.ts`.

## 13. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Extinction | 1 founder, or all of one sex, gives no births. With 2 founders all children are siblings, so the second generation cannot breed. | Balanced founder sexes; note under 4 humans; extinct state; Creator `add_human`. |
| Children know nothing | A newborn must find water within about a day (16 hours of thirst, then 12 hours of HP). Founders on `hard` died at about day 1 (section 2.1). | Parent bond (Q6) makes talk with the parent likely, and talk passes water facts (v2.0). Metric M4. |
| Population boom | 3 women, a child each every 3 days, can reach the cap within a generation; food and tick time suffer. | Cap; affinity threshold; measure. |
| Tick time and save size | Section 2.2. | C0 targets; cap 30 first. |
| Wolves too weak or too strong | Section 12: measured, bites in 18 of 20 seeds, almost no deaths. | Sated rule; accepted as a non-lethal danger (M7 amended). |
| Golden hashes | New keys or a stream draw while off would move them. | Optional keys, own streams, tests. |
| Unmerged branches | Conflicts in the same files and schema numbers. | P1, P2. |
| Scope creep | Grief, inheritance of knowledge, couples, pregnancy, fleeing wolves. | Out of scope; each needs its own approval. |

## 14. Test plan

| Test file | What it proves |
|---|---|
| `tests/simulation/population.test.ts` (new) | Accelerated config: founders balanced by sex and independent of archetype; ages, adulthood and old age at the right tick; each birth condition B1 to B7 blocks a birth on its own; child id, name, colour, traits within noise, archetype label, generation, position beside the mother; HP drain, regen, death by each cause; extinction event once. |
| `tests/simulation/death.test.ts` (new) | Death during conversation, invitation, food share, shelter rest and while selected: no throw, partner idle or interrupted, shelter place freed, names still resolve, `move_human` on the dead rejected. |
| `tests/simulation/wolves.test.ts` (new) | Only outdoor resters attacked; none inside shelters (also solid); 360-tick rule; sated rule; deer and hunting unchanged; placement distance. |
| `tests/human/buildAnchors.test.ts` (extend `build.test.ts`) | With the flag, a human whose shelters are out of reach builds, bounded by `maxShelters`; without it, unchanged. |
| `tests/simulation/golden.test.ts` | Default hashes unchanged; New Game hash unchanged with v2.2 removed from the config; new v2.2 New Game hash from C4. |
| `tests/simulation/determinism` (in `population.test.ts`) | Same seed, same JSON after 3 000 ticks, with births and deaths; `world.rng` and `animalRng` equal to a run with the feature off until the first death in a conversation. |
| `tests/simulation/replay.test.ts` (extend) | Replay with `add_human` and `remove_human`. |
| `tests/app/saveGame.test.ts` (extend) | Schemas 1, 13 and 15 upgrade; v2.2 round trip; compact tiles round trip equal to the array; malformed `population` dropped. |
| `tests/app/store.test.ts` (extend) | Selected human dies: follow off, record shown; `previous` pruned. |
| `tests/balance` | Step D runs (section 15). |

Commands per step: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## 15. Acceptance metrics

| # | Metric | Pass |
|---|---|---|
| M1 | Golden hashes: default ones, and New Game with v2.2 removed | Unchanged |
| M2 | Balance without v2.2 (default, `normal`, `hard`) | `BALANCE_OUT` identical to the base commit |
| M3 | Generation 3 reached within 57 600 ticks (1.33 lifespans; amended in step D2, see below), 20 seeds, `normal` | >= 15 of 20 seeds (`hard` reported, as D-070 left `hard` open) |
| M4 | Children reaching adulthood, `normal` | >= 60% |
| M5 | Extinct by tick 43 200, `normal` | <= 2 of 20 seeds |
| M6 | Population alive at tick 100 800 (70 days, all founders dead), 5 seeds, `normal` | >= 4 of 5 seeds |
| M7 | Wolves, `normal`, 20 seeds x 43 200 (amended in step D, see section 12) | At least one bite in at least 15 of 20 seeds; at least one bitten human plans an alarm shelter build (`alarmBuildHumans`) in at least 10 of 20 seeds; wolf share of all deaths at most 30% (no wolf death required); hunger and thirst deaths not above the wolves-off run |
| M8 | Tick time and save size at `maxPopulation` (measured at 28 or more humans, see step D2) | Section 9 targets |
| M9 | Manual (owner) | Births, deaths, wolves, Inspector, Creator add and remove, extinct banner, Thai texts |

### Step D2 measurements (`tests/balance/generations.balance.ts`)

World: the New Game config of the preset, so population, generations and wolves (6, damage 30) are on. M3 to M5 use 20 seeds x 43 200 ticks, M6 uses seeds 0 to 4 x 100 800 ticks. M4 counts children of generation 2 or later born at least `adultAgeTicks` before the end of the run; a child is grown when it lived to `adultAgeTicks`.

| Metric | `normal` | Pass | Result |
|---|---|---|---|
| M2 | `BALANCE_OUT` of main `bd95b3d` equals that of `592e640` (merge of C4c), for default `balance:fast`, and for `normal` and `hard` with `BALANCE_POPULATION_OFF=1` | Identical | Pass. The base is `592e640`, not `d299563`, because the shelter access work (T-045) changed `src/simulation` after C4c. |
| M3 within 43 200 ticks | 13 of 20 | At least 15 | Not met; amended, see below |
| M3 within 57 600 ticks | 16 of 20 | At least 15 (amended) | Pass |
| M4 | 226 of 226 children grown (100%) | At least 60% | Pass |
| M5 | 0 of 20 seeds extinct | At most 2 | Pass |
| M6 | 4 of 5 seeds alive at tick 100 800 (27, 29, 30 and 17 humans; seed 2 extinct at tick 80 840) | At least 4 of 5 | Pass, at the limit |

In these 20 seeds no human died of hunger, thirst or wolves; all 121 deaths were old age. `hard` (reported only): M3 12 of 20, M4 190 of 196 (96.9%), M5 1 of 20 extinct (seed 17, tick 33 708, four deaths of thirst and no child). Eighteen humans died of thirst in 8 seeds, none of hunger or wolves.

M3 diagnosis. The 7 seeds that miss generation 3 within 43 200 ticks were measured again to 72 000 ticks. Seeds 19, 11, 14 and 16 reach generation 3 at ticks 47 560, 56 125, 57 278 and 58 527: their pace is slow, not blocked. Seeds 2, 6 and 8 never reach it: the second generation has one woman and 6 to 8 men (seeds 2 and 8) or no man and woman who share no parent (seed 6, which went extinct at tick 64 976). With 3 founder women and 3 founder men, the random sex of children and the kin rule (B7) leave too few pairs. Birth counts do not separate the missing seeds from the others (5 to 14 births against 6 to 16), so `birthCooldownTicks` and `birthAffinity` were not changed. Since the pace is set by the lifespan, not by a defect, the owner approved a window of 57 600 ticks (1.33 lifespans) with the same 15 of 20 threshold. The window was chosen after seeing the data. Known weakness: about 3 of 20 seeds (15%) of `normal` stay at 2 generations and may die out; raising the founder count would reduce it, but changes the goldens and every measurement, and was not done.

M8 was measured when the population is 28 or more, not at tick 4 000: at tick 4 000 `normal` has only the 6 founders, because births start after `adultAgeTicks` 7 200. Seeds 1 and 3, 3 000 ticks each from the first tick with 28 humans, run twice on a shared machine (other sessions used 27 to 34% of the CPU):

| Seed | Run | Mean ms (target 10) | p99 ms (target 25) | Save MB (target 3) |
|---|---|---|---|---|
| 1 | 1 | 8.71 | 26.76 | 1.26 |
| 1 | 2 | 10.12 | 28.21 | 1.26 |
| 3 | 1 | 8.23 | 31.07 | 1.05 |
| 3 | 2 | 4.03 | 11.55 | 1.05 |

The save size passes with a wide margin. Time varies up to 2x between runs of the same world, so the numbers are values of this machine. In seed 1 the p99 exceeds 25 ms in both runs and the mean touches 10 ms, so M8 is recorded as not clearly met at 30 humans. The cost is in `decisionSystem` (section 2.3); lowering it is a separate performance task outside v2.2. The cap of 60 humans is not raised: the 60-human targets were not met in C0 and were not measured again.

## 16. Step plan

Each step ends green on typecheck, lint, tests and build.

| Step | Work | Gate |
|---|---|---|
| C0 | After P1 and P2: repeat Phase A (P4); profile; fix the top cost items with identical behaviour; compact `Memory.tiles` at save time and its schema. | YELLOW |
| C1 | Sex and age: `Life`, `Population`, founders, config blocks, population stream, Inspector sex and age, save schema. | RED part 1 |
| C2 | Birth: `birthSystem`, inheritance, records, events, UI text. | RED part 2 |
| C3 | HP and death: `lifeSystem`, `removeHuman`, section 6, extinction, Creator `add_human` and `remove_human`, save schema. | RED part 3 |
| C4 | PR 1 (C4a, done): `buildAnchors` fix behind its flag, measured alone, left off in New Game (section 2.4). PR 2 (steps C4b to C4d): wolves (placement, movement, attack), the alarmed-human reaction (the A7 rule for alarmed humans only; the flag stays off, owner Q2), events, save schema 19, v2.2 New Game golden (section 2.5). PR 3: drawing, snapshot field, World Status wolf counts, Inspector last attack and alarm. | RED part 4 |
| D | Multi-generation balance (M3 to M8), tuning within this design's values, cap 60 if M8 allows. Part 1 (wolves, M7) and part 2 (M2 to M6, M8) are measured; the cap stays 30. | YELLOW |
| E | Docs: ARCHITECTURE, MODULES, TESTING, V2_SPEC, decision log entry after approval; tag `v2.2` on the owner's word. | GREEN |

At approval the decision entry amends D-008 (death allowed in New Game worlds with population on) and adds wolves to the D-051 scope of `v2.2`.

## 17. Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| Q1 | Approve this design, the D-008 amendment and wolves inside `v2.2`? | Yes. |
| Q2 | Birth threshold: affinity >= 15 on both sides? | Yes. 40 would almost never fire (section 2.1). Tune in D. |
| Q3 | Population cap: 30 until the 60-human cost targets are met, then 60? | Yes. 60 today means about 30 ticks per second and 25 MB saves. |
| Q4 | Keep adult 5 days, lifespan 30 +/- 5, cooldown 3 days? | Yes; tests use an accelerated config. |
| Q5 | Founders start as adults aged 5 to 10 days? | Yes. Otherwise nobody can have a child for 5 days. |
| Q6 | Parent and child start with affinity +10 towards each other? | Yes. Helps a child that knows nothing learn water from a parent. |
| Q7 | A wolf that has attacked is sated for 720 ticks and walks at random? | Yes. Without it a wolf can kill a tired human in one or two nights (section 12). |
| Q8 | 6 wolves, measured against 12 in step D? | Yes. |
| Q9 | Humans do not see or flee wolves in `v2.2`; they only react after an attack? | Yes. |
| Q10 | The living keep their memory of the dead, with no grief or death notice? | Yes. |
| Q11 | Extinction: world keeps ticking, clock paused, banner, Creator may add humans? | Yes. |
| Q12 | `add_human` takes sex and archetype from the Creator and draws nothing? | Yes. |
| Q13 | Compact `Memory.tiles` encoding at save time in C0? | Yes. |
| Q14 | `buildAnchors` fix behind a flag on in New Game only? | Yes. |
| Q15 | A child's archetype label is the archetype nearest to its traits? | Yes. |
| Q16 | Fewer than 4 founders with population on: a note only, no block? | Yes. |

## 18. Where this design departs from the approved plan

| Plan | This design | Why |
|---|---|---|
| Cap 60 | 30 first, 60 after C0 and M8 | Section 2.2 cost. |
| Steps C1 to C4, D | C0 added first | Cost and save size must be fixed before the population can grow; Phase A must be repeated after P1 and P2. |
| Save schema 15+ | 16+ | `feat/shelter-object` takes both 14 and 15. |
| Wolf rules of DANGEROUS_ANIMALS | Adds the sated rule and drops the energy penalty | A wolf that stays kills a tired human within a night or two; HP is now the single penalty, so effects stay separable. |
| "Feature off = unchanged golden hashes" | Also: the New Game golden runs with v2.2 removed, plus a new v2.2 golden | New Game turns v2.2 on, so its hash must move otherwise (A12). |
| Child knows nothing | Kept, with a parent bond (Q6) | Without help children may die as often as `hard` founders on day 1. |
