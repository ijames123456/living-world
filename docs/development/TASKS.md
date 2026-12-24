# Tasks

| ID | Task | Gate | Status |
|---|---|---|---|
| T-001 | Foundation documents | YELLOW | Done, awaiting owner review |
| T-002 | Architecture design (`ARCHITECTURE.md`) | RED | Approved |
| T-003 | Project scaffold | YELLOW | Done |
| T-004 | Seeded RNG and world generation | YELLOW | Done |
| T-005 | Humans, needs, tick loop and time controls | YELLOW | Done |
| T-006a | Perception, memory, movement and Explore | YELLOW | Done |
| T-006b | Priority rules, Utility AI and survival actions | YELLOW | Done |
| T-007a | C0: shared contracts for Wave 1 | YELLOW | Done |
| T-007b | C1: Socialize | YELLOW | Done |
| T-008 | C2: Event Log | GREEN | Done |
| T-009 | C3: World Status | GREEN | Done |
| T-010 | C4: Inspector relationships and experiences | GREEN | Done |
| T-011 | C5: slow seed test and Phaser chunk | GREEN | Done |
| T-012 | C6: integration and balance | YELLOW | Done |
| T-013 | C7: V1 release | YELLOW | Done, tagged `v1.0` |
| T-014 | C8: 8×, 16×, 32× speeds | YELLOW | Done |
| T-015 | C9: 256 × 256 map | RED | Done |
| T-016 | C10: draggable camera | YELLOW | Done |
| T-017 | C11: interface redesign | YELLOW | Done |
| T-018 | C12: diagonal movement | YELLOW | Done |
| T-019 | C13: camera follow | YELLOW | Done |
| T-020 | Inspector tabs and UI fixes | GREEN | Done |
| T-021 | Save and load game (autosave, Save button, New world button) | YELLOW | Done |
| T-022 | V2.0 step T1: balance harness and baseline (D-049 numbers, M4, M5), no `src` change | GREEN | Done |
| T-023 | V2.0 step T2: data model, `Memory.heard`, config, save schema 2 with upgrade | YELLOW | Done |
| T-024 | V2.0 step T3: telling facts in conversation | YELLOW | Done |
| T-025 | V2.0 step T4: confirmation and forgetting | YELLOW | Done |
| T-026 | V2.0 step T5: Explore lure, enable the feature | YELLOW | Done |
| T-027 | V2.0 step T6: UI (Inspector, Event Log) | YELLOW | Done |
| T-028 | V2.0 step T7: balance run, tuning, docs, tag `v2.0` | YELLOW | Done (D-056, tag `v2.0` at `28f41c7`) |
| T-029 | New Game screen, IndexedDB save, file export/import (D-055) | YELLOW | Done (reviewed, merged in PRs 2 and 3) |
| T-030 | Build shelter action: T-030a wood, T-030b build and capacity, T-030c no starting shelter and random spawn (see plan below) | RED | T-030a (D-061, PR 12), T-030b (D-062, PR 15) and T-030c (D-063, PR 18) done and merged into `main`; review fixes merged (PR 19); social contact without a starting shelter addressed by clustered spawn (D-065) and birthplace as home (D-066, PRs 21 and 23), merged |
| T-031 | Stacked: T-031a traits and 3 archetypes, T-031b share food, T-031c animals, T-031d hunting (see plan below) | RED | Approved by the owner; T-031a on `feat/traits` (PR 22), T-031b on `feat/share-food`, T-031c on `feat/animals`, T-031d on `feat/hunt` |
| T-032 | Stale knowledge config in old saves, `SAVE_SCHEMA` 3 (D-057) | GREEN | Done, merged (PR 4) |
| T-033 | Dev world log per world id, pruned after 24 h (D-058) | YELLOW | Done, merged (PR 8) |
| T-034 | Log what each speaker told and the `storeHeard` result (D-059) | GREEN | Done, merged (PR 10) |
| T-035 | V2 spec (`docs/specifications/V2_SPEC.md`) and v2.2 risk stub (`docs/architecture/V2_POPULATION_GENERATIONS.md`) | GREEN | Done, awaiting owner review |
| T-036 | Choppable tree tiles: remove the `TreeNode` wood resource, chop the `tree` terrain tile, 3 wood a tree, felled tile becomes grass, no regrowth, save schema 11 (D-073) | RED | Approved by the owner; implemented on `feat/chop-trees`, not committed |
| T-037 | Icon rail for the three right-side panels, closed on load, one open at a time (D-074) | YELLOW | Approved by the owner; implemented, PR #39 |
| T-038 | Joined map edges (toroidal world): neighbour and distance maths centralised in `grid.ts`, `wrap` on the grid size and config (New Game only), wrap-aware movement, pathfinding, perception, memory, explore, social, hunting, sharing, deer and generation (periodic noise), endless seamless camera, save schema 12 (D-075) | RED | Approved by the owner; implemented on `feat/wrap-world` |
| T-039 | Performance: publish snapshots at most 10 times a second and cache the tile counts behind `getKnowledge` (D-076) | YELLOW | Approved by the owner; implemented, PR #43 |
| T-040 | Camera zoom (levels 1 to 4, default 2) and hiding copy cameras out of view (D-077) | YELLOW | Approved by the owner; implemented, PR #45 |
| T-041 | V2.1 Creator intervention, steps T0 to T6 of the design (D-078) | RED | Design approved; T0 and T1 done on `feat/creator-commands`, T2 on `feat/creator-save`, T3 on `feat/creator-replay`, T4 on `feat/creator-store`, T5 on `feat/creator-ui`, T6 (docs) on `feat/creator-docs`; C2 passed on `886a95d` (`main` since moved to `f80bbe8`, camera zoom, no simulation change); merged (PRs #35 to #44); C8 run by the agent in headless Edge; done (D-079), tag `v2.1` |
| T-042 | Solid shelters with a door and n/max, one human per work tile, action animations (D-080). Phases: P1 geometry helpers; P2a walls, door and routes; P2b hiding people inside; P3 counter; P4 animation table; P5 work tiles; P6 balance, New Game flags, docs | RED | Approved; P1 implemented; P2a implemented (flag `solidShelters`, off by default and in New Game; save schema 13); P2b implemented (`isInside`: a human inside is left out of others' percepts, answers no invitation, and cannot be invited, talked to or given food); P3 implemented (`n/max` on each roof and in World Status); P4 implemented (activity animations from the `ANIMATIONS` table, humans inside a solid shelter hidden, camera follows the shelter); P5 implemented (flag `exclusiveSpots`, off by default and in New Game; save schema 15: one human per work tile, `world/workSpots.ts`, `SeenHuman.busy`, no Creator bush on a solid shelter's entry tile); P6 implemented (balance run, both flags on in New Game, docs, browser check); waiting for owner check |
| T-043 | V2.2 design: population, birth, aging, death and wolves (`docs/architecture/V2_POPULATION_GENERATIONS.md`), Phase A measurements recorded | RED | Design approved (D-081) on branch `docs/v2.2-design`; `feat/shelter-object` merged (PR #47), `fix/find-water-early` closed; C0 done (PR #49); C1 (sex and age) merged (PR #52); C2 (birth) PR #54; C3a (death) implemented on `feat/v2.2-c3`; C3b (Creator add and remove human) merged (PR #56); C4a done on `feat/v2.2-c4a`: flag `ai.buildWithoutReachableShelter` built, off in New Game, A7 deferred to PR 2 (both measurement rounds failed, design 2.4); C4 PR 2 (wolves and the alarmed-human reaction; the C4a flag stays off, owner Q2) merged (PR #58, design 2.5); C4 PR 3 (wolf drawing, World Status and Inspector, `place_food` fix) on `feat/v2.2-c4c`; step D done (wolves M7 PR #62, M2 to M8 PR #73); step E (docs) on `docs/v2.2-e`; owner's M9 check passed, tag `v2.2` (D-090). Open: M8 p99 above 25 ms (separate performance task), cap stays 30 |
| T-044 | Solid food bushes, gathered from beside, one gatherer per bush (D-082). Phases: P1 flag, tile, placement, save schema 17; P2 routes and gathering; P3 facing the bush; P4 balance, New Game flag, docs | RED | Approved; P1 to P4 implemented (flag `solidBushes`, on in New Game, off by default); waiting for owner check |

### T-031 plan (approved, stacked PRs)

Each branch has its own worktree under `.claude/worktrees/` and is cut from the one before; retarget a PR to `main` once the one below it merges.

1. **T-031a** `feat/traits` (base `main`): D-064. Traits, `hunter`, `caretaker`, `loner`, save schema 7, New Game 6 humans, 6-human balance numbers.
2. **T-031b** `feat/share-food`: action `share_food`. The giver sees another human with `hunger` under 40 (config; a `hungry` flag in `Percepts`) and holds at least 2 food. Affinity: receiver +8, giver +3; familiarity +5 both; experiences `gave_food`, `received_food`. Cooldown `lastSharedTick`, separate from `lastInteractionTick`. A receiver who is gathering stops. Count shares in balance; if almost none, stop and ask.
3. **T-031c** `feat/animals`: one animal (deer) with its own `world.animals` and `world.animalRng`, never `world.rng` or `nextId`; wanders on grass, does not flee or attack; save schema 9; config flag off.
4. **T-031d** `feat/hunt`: action `hunt` on an animal in view; meat goes into `inventory.food`; no weapons or crafting; flag on in New Game only.

Sharing and animals are off in `DEFAULT_CONFIG` and in older saves. Golden hashes are never retaken: new keys are left out of them.

### T-030 plan: build shelter action (split in three parts)

Planned only. Building and wood are not in V1_SPEC, and V1_SPEC excludes crafting and complex economy, so the owner must approve the scope first. Owner choices ("ตามแนะนำ" unless noted):

- Wood source (owner choice B): trees are finite and regrow slowly, like bushes.
- Cost: 3 wood per shelter. Work time `workTicks` to build.
- Where: a free grass tile near the existing shelter.
- Who: every human.
- Limit: at most 5 shelters. Each shelter holds at most 3 humans.
- Shelter full: the human walks to another known shelter with room. If none, the human rests outside at the normal rate.
- Order (owner): wood first (T-030a), then build and capacity (T-030b), then no starting shelter and random spawn (T-030c).
- Delivery (owner): stacked PRs. Branch `feat/wood` (worktree `.claude/worktrees/wood`) opens PR 1 against `main`. Branch `feat/build-shelter` (worktree `.claude/worktrees/build-shelter`) is cut from `feat/wood` and opens PR 2 against `feat/wood`. After PR 1 merges, retarget PR 2 to `main` and rebase.

#### T-030a: wood

Done on branch `feat/wood` (D-061), merged into `main` (PR 12). Differences from the steps below: trees are not a `Discovery` and are not shared in conversation yet (step 5 "may share"), because that would add events, experiences and random draws and so change seeds; `treeNearCount` and `treeNearDistance` were added so that some wood is near home; tree ids do not use `nextId`.


1. Add resource kind `tree` next to the bush kind in `src/simulation/engine/types.ts` (amount, capacity, `regrowProgress`). Keep food and wood rules separate.
2. Config: `woodCapacity`, `woodRegrowTicks`, `treeCount`, `inventoryCapacity` for wood. Place trees in `createWorld.ts` on grass, reachable (`ensureReachable`), and not on the shelter or spawn points.
3. Regrow in `src/simulation/engine/systems/resources.ts`, same pattern as bushes.
4. Add `wood` to `Human.inventory`. Check save schema (`SAVE_SCHEMA`) and old saves.
5. Action `gather wood` in `systems/action.ts`, like gather food. Perception sees trees, memory stores them, and `heard`/`knowledge` may share them.
6. `ai/utility.ts` and `ai/targets.ts`: a human gathers wood only when it wants to build (T-030b). In T-030a the code exists, tested, but no utility score uses it, so existing seeds do not change.
7. Rendering and labels: draw trees (colour exists in `WorldScene.ts`), Thai labels, inspector shows wood.
8. Tests: same seed gives same result, regrow, gather, reachability, save round trip. Docs and a new decision D-0xx.

#### T-030b: build and shelter capacity

Done on branch `feat/build-shelter` (D-062), merged into `main` (PR 15). Differences from the steps below: a human wants to build only when every known shelter within `maxShelterSteps` turned it away recently (`Place.fullSeenTick`), because sites must lie near a known shelter (owner: "near the existing shelter"); so with the default 3 humans and capacity 3 nobody builds and existing seeds behave the same. A human that knows no shelter does not build (T-030c must give sites another anchor). Sites keep one tile clear of other shelters. Trees are still not told in conversation (deferred). `SAVE_SCHEMA` 5.

1. Add `Activity.kind = 'build'` in `src/simulation/human/activity.ts`.
2. Utility score: build when energy is low, no known shelter with room is near, shelters < 5. Gather wood first if wood < 3.
3. Walk to the tile, work N ticks, spend 3 wood, add a `Structure` through the action system.
4. Shelter capacity 3: count occupants per shelter. A full shelter is skipped when picking a rest target. If none has room, rest outside.
5. Write the new shelter to memory as a `shelter` discovery so others learn it.
6. Event `structure.built`, Thai label, Phaser rendering, tests, docs, and a decision D-0xx that changes D-009 (shelter is no longer only pre-placed).

Risks: `Structure = Shelter` is the only kind; `listStructures().some(contains)` runs on every rest tick, so check performance and occupant counting; T-030b changes seeds, so balance (D-047, D-049) needs a re-run; wood adds a second resource to inventory, perception and memory; overlaps V2 Creator Intervention (shelters, `docs/architecture/V2_CREATOR_INTERVENTION.md`).

#### T-030c: no starting shelter, random spawn (owner request, separate PR)

Done on branch `feat/no-start-shelter`, stacked on `feat/build-shelter` (D-063), merged into `main` (PR 18). Differences from the plan below: `startingShelter` is optional and absent means true, so `DEFAULT_CONFIG` keeps the shelter; `SAVE_SCHEMA` is 6 (schema 5 saves load); `?seed=` test worlds follow New Game (false); a human that knows only shelters it cannot reach still does not build; the 0.6 rest weight without a known shelter is kept; tree and lake distances were not re-tuned because survival held. Open: without a starting shelter conversations fall from 451 to 108 and social need sits at 0 about 60% of the time, because each human settles alone; the owner chooses whether to accept it or add a rule (spawn spacing, a meeting pull, or shared building). Known limitations: a human that knows no shelter may start a build when the world already holds `maxShelters` and retries every 720 ticks; `homeOf` uses a shelter's top-left `pos` and `homeRoute` its centre (one tile apart, kept for golden hashes).

Review fixes after the merge (branch `fix/t030-review`): the camera starts on the first human, not on the mean of all positions; `buildPlan` no longer limits site candidates to the nearest 20 before the reachability check, so unreachable sites cannot hide reachable ones; the drinking spot a human tells is measured from its nearest known shelter (`homeShelter`, now in `memory/memory.ts`), not from the shelter with the smallest id. Deferred: retry when the world is full of shelters; build before drink.

Needs T-030b merged first. Changes D-009 (shelter pre-placed) and the world layout rules; RED.

- New Game has no shelter. Humans start without one and build their own (T-030b). Config `startingShelter` (new games `false`; old saves and existing tests keep `true`, so golden hashes and old saves stay valid).
- Humans spawn at random reachable grass anywhere on the map (owner choice B). No cluster, no start area.
- Risk: a human may start far from water and food and far from other humans, so early deaths and no social contact are possible. Balance (D-047, D-049) must be measured; if survival fails, the agent stops and proposes options to the owner (for example a minimum spawn spacing or a water/food reach rule). Do not add such a rule without approval.
- Spawn tiles must lie in the one connected grass region that holds water and food (`ensureReachable`), with distinct tiles and a fixed pick order from the seeded RNG.
- A world anchor (map centre, no shelter) replaces the shelter as the base for lakes, groves, trees and `ensureReachable` in `createWorld.ts`, `world/structures.ts`, `world/trees.ts`.
- Code that assumes a first shelter: `addTrees` (`structures[0]`), `saveGame.ts` upgrade, `ai/explore.ts` home position, `ai/utility.ts` weight 0.6 when no shelter is known (this becomes the start state). Also `buildAnchors` in `ai/targets.ts` (D-062): a human that knows no shelter never builds, and a full shelter is the only build trigger; T-030c needs a site anchor and a trigger for a human with no shelter.
- Re-measure balance (D-047, D-049, D-056) from scratch; re-tune tree and lake distances; decision D-0xx; docs.
- Delivery: PR 3 stacked on PR 2 (`feat/no-start-shelter` from `feat/build-shelter`).


`MODULES.md` is in `docs/architecture/`, `TESTING.md` in `docs/development/`.
| T-045 | Shelter owners, kin access, requests, upgrades (D-083, `docs/architecture/SHELTER_ACCESS.md`). PR 1 owner fields, kin and access rule; PR 2 request, grant, refuse; PR 3 measure and turn on in New Game (stop point); 4a, 4b, 4c stopped (D-086) | RED | Whole plan approved 2026-12-18; PR 1 is PR #60 (`feat/shelter-access`); PR 2 (D-084) is PR #61; PRs 1 to 3 merged (PR 3 is #66, D-085, kin beds, on in New Game); 4a to 4c not built, stopped by the owner after a demand measurement (D-086) |
| T-046 | Bring existing `src/` code to the JSDoc and 40-line function rules (AGENTS.md). Measured: 25 functions over 40 lines, 165 without JSDoc. Rounds: R0 ESLint `max-lines-per-function` as `warn` for a baseline; R1 UI, app and rendering (split and JSDoc); R2 simulation splits, one PR per module, after checking open branches, with same-seed tests first; R3 JSDoc in simulation and shared; R4 rule becomes `error`. Each round must pass typecheck, lint, test and build | RED | R0 (#65), R1a `src/app` (#67), R1b `src/ui` (#68) and R1c `src/rendering` (#69) merged; R1 closes with `newGameOptions.ts` JSDoc. `src/app`, `src/ui` and `src/rendering` have no `max-lines-per-function` warning and no function without JSDoc. 13 warnings remained before R2, all in `src/simulation`. R2 plan approved: one PR per module, same-seed tests first (`tests/simulation/refactorR2*.test.ts`). R2-4 `social` (`advanceSocialize`, `endConversation`, `factCandidates`, `shareKnowledge`, PR #83) merged; R2-5 `engine` (`createWorld`, `memorySystem`, PR #84) done, leaving 7 warnings; R2-1 `world` (`createShelterAccess`, `placeGroves`, PR #72) done, leaving 5 warnings; R2-2 `human` (`bear`, `addAdult`, PR #74) done, leaving 3 warnings (its tests build births and Creator `add_human` scenarios because no golden run calls these two); R2-3 `ai` (`chooseExplorePath`, `answerInvitation`, `buildPlan`, PR #78) done, no warning left, so R2 is complete. R3 done (PRs #94, #97, #99, #102, #105, #107, then R3-7 with `npm run jsdoc:check`): no gap left in `src/simulation` and `src/shared`. The check found 145 functions with incomplete JSDoc in `src/app`, `src/rendering` and `src/ui` (left by R1, or added since). Owner approved a round for those 145: R3-8 `src/rendering` (PR #112), R3-9 `src/app` (PRs #114, #116, the latter splitting `indexedDbStore`), R3-10 `src/ui`; `npm run jsdoc:check` now finds no gap in `src/`. R4 done: `max-lines-per-function` is `error`, so T-046 is complete |
| T-047 | Outdoor rest with a free bed elsewhere (D-088). Cause measured (shelter beyond `maxShelterSteps`), optional `ai.restShelterSteps` added and left off, harness `tests/balance/shelterReach.balance.ts` | GREEN to measure, RED to turn on | Done 2026-12-22: merged in PR #80 (D-088). The cause is measured; `restShelterSteps` stays off by the owner's decision, to be re-checked only if outdoor rest or wolf bites become a goal |
| T-048 | UI redesign (D-089): shared panel and button styles, new layout, game Menu with pause and Esc | YELLOW | Done: PR #86 merged (`444184c`) |
| T-049 | Trait drift step 1: data and save schema 22 (D-091, `docs/architecture/V2_TRAIT_DRIFT.md`) | YELLOW | Done, merged in PR #98 |
| T-050 | Trait drift step 2: rules (`traitDriftSystem`, `set_trait` sets both, D-091) | YELLOW | Done, PR #101. Next: step 3 (visibility) |
| T-051 | Check the code findings from the T-046 R3 JSDoc pass (seen by reading, none reproduced by a test). Possible bugs: (1) `moveOffFootprint` moves humans and deer off a new solid shelter but not wolves; (2) `siteReached` ignores `avoid` when shelters are not solid but `enterRoute` does not, so `buildPlan` can return null without trying another site; (3) `chooseFact` returns the last fact, not null, when every weight is 0; (4) `relocate` (hunting) does not avoid tiles of other deer; (5) `seeTilesWrapped` can list a tile twice when the view is wider than the map. Also: `askTargets` has no cap on route searches (measure first); the comment above `regions` in `world/base.ts` is out of date (`commands.ts` changes the map too). Each fix needs a failing test first; a change to simulation results needs a same-seed check | GREEN to check, fixes gated per item | Open, not started |
| T-052 | Click a shelter in World Status and the camera goes there, with a short frame (D-094) | YELLOW | Done, merged in PR #106 |
| T-053 | Localize the UI in Thai and English (D-095). Thai is the default. New Thai wording needs the owner's review first (AGENTS.md, Thai text). Steps, one PR each: (1) characterization tests; (2) `src/ui/i18n/` and context, move `labels.ts`; (3) `EventLog`, `HumanInspector`; (4) the other components and a test that no Thai is left outside `th.ts`; (5) language switch in `GameMenu` and `NewGameDialog`, kept in `localStorage`, `<html lang>`, docs. Thai snapshots do not change in steps 2 to 4. No change to simulation, rendering or saves | RED | Done (PR #108, #111, #115, #118, #121; Thai wording fixes PR #120) |
| T-054 | "น่าจับตาตอนนี้" list at the top of the Human Inspector: who to follow, at most three humans, click selects and follows (D-096) | YELLOW | Implemented on `feat/watch-list`, not merged |
| T-055 | Trait drift step 3: change since birth and "now acts like X" in the Inspector (D-091, D-097) | YELLOW | Implemented on `feat/trait-drift-visibility`, approved by the owner, merged in PR #113 |
| T-056 | Trait drift step 4: balance runs, drift off against on (D-091) | YELLOW | Rule table and gate changed (D-099); gate passed (`V2_TRAIT_DRIFT.md`, Balance results). PR from `feat/trait-drift-balance` |
| T-057 | Day and night: named periods, darker map, sleep at night, shorter night vision (D-098, V3_SPEC theme D) | RED | Direction approved, implementation not started |
| T-058 | Files under `src/` at most 400 lines (AGENTS.md, Code rules): split the longer ones, then ESLint `max-lines` as `error` | YELLOW | Done |
| T-061 | V3 theme A: communities, 10 steps (`V3_COMMUNITIES.md` section 13, D-103, D-104, D-105) | RED | Steps 1 (PR #141), 2 (PR #148, D-110) and 4 (PR #149, D-111) merged. Step 5 (data, schema 23) merged (PR #152). Step 6 (group life) merged (PR #154). Step 7 (relaying) merged (PR #156). Step 8 (settling) merged (PR #158), `settle` off by default (D-112). Step 9 (view) implemented on `feat/v3a-view`; Thai strings owner approved. Steps 3 and 10 not started (step 3 not needed for speed so far) |
| T-059 | Trait drift step 5: on in New Game (D-100) | YELLOW | Implemented on `feat/trait-drift-on`, PR open |
| T-060 | HUD redesign PR 1 of 4: theme colors and centred Menu (D-102) | RED | Done (PR #138) |
| T-062 | HUD redesign PR 2 of 4: panel dock replaces the side rail; top left bar shows day, time and population, and the seed moves into the Menu (D-102) | RED | Implemented, PR open (branch `feat/ui-hud-2-dock`) |
| T-063 | HUD redesign PR 3 of 4: human cards along the bottom replace the watch list, with a show/hide toggle (D-102, D-106) | RED | Implemented on `feat/ui-hud-3-cards`, not committed |
| T-064 | HUD redesign PR 4 of 4: two column inspector, phone bottom sheet, panel close button, speed dropdown, cards hidden on short screens (D-102, D-107) | RED | Implemented on `feat/ui-hud-4-inspector`, not committed |
| T-065 | Event Log merges neighbouring identical rows into one with a "×n" count (D-108) | YELLOW | Implemented on `feat/event-log-repeat`, PR open |
| T-066 | 32x32 human sprites in hide clothing with hair styles and a 4-frame walk (D-109) | YELLOW | Done, merged (PR #147) |
| T-067 | 32x32 deer and wolf sprites, side view, with a 4-frame walk (D-109) | YELLOW | Done, merged (PR #150) |
| T-068 | 32x32 code-drawn terrain: grass, pine, rock, round bush and a curved water shore (D-109) | YELLOW | Done, merged (PR #151) |
| T-069 | Shelter as one 96x96 thatched hut picture; the Tiny Town pack is removed (D-109) | YELLOW | Done, merged (PR #153) |
| T-070 | Animal actions: a standing deer grazes and looks about, a standing wolf watches and sniffs, a biting wolf pounces; the sleeping pose waits for the real rest state (D-109) | YELLOW | Done, merged (PR #155) |
| T-071 | Human actions: a standing human breathes and looks to both sides, flinches when bitten, slumps while a need is critical (D-109) | YELLOW | Done, merged (PR #157) |
| T-072 | Animal rest: deer and wolves lie down on a fixed cycle, curled asleep (D-109, D-113) | RED | Implemented, not merged |
