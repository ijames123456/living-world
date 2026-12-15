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
| T-030 | Build shelter action: T-030a wood, T-030b build and capacity, T-030c no starting shelter and random spawn (see plan below) | RED | T-030a (D-061, PR 12), T-030b (D-062, PR 15) and T-030c (D-063, PR 18) done and merged into `main`; review fixes on `fix/t030-review`; social contact without a starting shelter addressed by clustered spawn (D-065) and birthplace as home (D-066, `feat/seek-acquaintance`), not merged |
| T-031 | New archetype dimensions and 3 new archetypes (planned, not started; see plan below) | RED | Plan recorded, awaiting owner approval of scope |
| T-032 | Stale knowledge config in old saves, `SAVE_SCHEMA` 3 (D-057) | GREEN | Done, merged (PR 4) |
| T-033 | Dev world log per world id, pruned after 24 h (D-058) | YELLOW | Done, merged (PR 8) |
| T-034 | Log what each speaker told and the `storeHeard` result (D-059) | GREEN | Done, merged (PR 10) |
| T-035 | V2 spec (`docs/specifications/V2_SPEC.md`) and v2.2 risk stub (`docs/architecture/V2_POPULATION_GENERATIONS.md`) | GREEN | Done, awaiting owner review |

### T-031 plan: archetype dimensions and new archetypes

Planned only. It changes D-027 (traits are curiosity, sociability, diligence, caution), the `Traits` type, utility weights and balance, so the owner must approve it first. The owner has not yet confirmed what "dimension" means or the proposed set; the proposal below is the default.

- New traits (0..1, same as the existing four): `courage` (how far from home), `generosity` (sharing food and facts, ties to V2 knowledge transfer), `patience` (tolerance for waiting and repeated work).
- New archetypes, 6 in total:
  - `hunter`: high diligence and courage, low sociability.
  - `caretaker`: high generosity and sociability, high caution.
  - `loner`: high curiosity, lowest sociability.
- Files: `src/simulation/engine/types.ts`, `src/simulation/human/createHumans.ts`, `src/ui/labels.ts`, `src/ui/HumanInspector.tsx`, `src/simulation/ai/utility.ts` (new traits must change behaviour), `docs/architecture/ARCHITECTURE.md`, `docs/decisions/DECISION_LOG.md` (replaces D-027), and tests that fix the archetype count (`tests/human/humans.test.ts`, balance tests).
- Risks: archetype is picked by `i % 6` and new traits use more RNG, so existing seeds give different results; survival needs re-tuning (D-047, D-049); a trait that does not affect behaviour is meaningless, so each must be wired into utility; the old explorer and settler explore shares are almost equal (48% and 47%, SPRINT_PLAN.md line 76), so the new traits should widen that gap.
- Related: T-030 may later limit who can build by archetype.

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
