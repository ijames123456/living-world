# Testing

Vitest, Node environment. 64 files, 676 tests (2026-12-17). Slow runs live in `*.long.test.ts`.

## Commands

| Command | Runs |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, including the layer import rules |
| `npm test` | all tests (`vitest run`) |
| `npm run test:quick` | all tests except `*.long.test.ts`, for use while writing code |
| `npm run build` | typecheck, then the Vite build |

`test:quick` skips the long determinism, replay, fuzz and survival runs, so it can miss an engine regression. Run `npm test` before every commit. Vitest runs files in parallel but the tests of one file one after another: put a new slow test in its own `*.long.test.ts` file.

CI (`.github/workflows/ci.yml`) runs `npm test` in three shards (`--shard=1/3` to `3/3`), because one runner took over 13 minutes. The `test` job passes only when all three do.

Before a milestone: all four, then a browser check (`npm run dev`, speed 32×, select a human, drag the map, Save and New world). While `npm run dev` runs, each world writes `.logs/worlds/<worldId>.jsonl` (D-058): events, a daily summary, and a header with the knowledge config. The agent can read these instead of simulating. Logs unchanged for 24 h are deleted.

## Test files

| File | What it proves |
|---|---|
| `tests/architecture/layers.test.ts` | `simulation` and `shared` import no Phaser, React or DOM; layer rules hold. |
| `tests/simulation/rng.test.ts` | Seeded PRNG repeats, serializes and derives sub-seeds. |
| `tests/simulation/grid.test.ts` | 8-direction movement without corner cutting (D-042). |
| `tests/simulation/wrap.test.ts` | Joined map (D-075): grid maths, neighbours, paths and the fast search across the seam with no corner cutting; config validation; periodic noise with no jump at the seam; wrap-off terrain unchanged; lakes across the seam; New Game worlds valid with no shelter straddling the seam; walking, seeing (tiles, bushes, humans, deer, shelters), talking, hunting, sharing and deer steps across the seam; hearsay water, home shelter and explore frontiers across the seam. |
| `tests/simulation/clock.test.ts` | Ticks per second at 1× to 32×, pause, burst cap, `alpha`. |
| `tests/simulation/tick.test.ts` | Determinism over 2 000 ticks, also after a JSON round trip; need drain; critical status. |
| `tests/simulation/worldStatus.test.ts` | World totals are read-only and correct. |
| `tests/simulation/commands.test.ts` | Each Creator command: effect, rejection reasons, log record, event (D-078). |
| `tests/simulation/replay.long.test.ts` | A live run with commands and a replay from `world.creator` give identical JSON, default and New Game. `replay.test.ts` holds the replay limits. |
| `tests/simulation/commandFuzz{A,B}.long.test.ts` | Random commands over 20 seeds x 2 000 ticks (10 per file) break no invariant. `commandInvariants.ts` and `commandScript.ts` are the shared helpers. |
| `tests/human/creatorPerception.test.ts` | What inhabitants notice of an intervention, and nothing more. |
| `tests/rendering/tileAt.test.ts` | World coordinates to tile: outside a map with hard edges is null; on a joined map (D-075) a position past an edge, or in a copy, folds onto the map. |
| `tests/world/generation.test.ts` | Same seed gives the same world; 200 seeds are valid and reachable; path carving. |
| `tests/world/trees.test.ts` | Tree tiles (D-073): no wood resources, `woodLeft`, `chopTree` keeps partial wood in `treeWood` and fells the tree into grass, `woodPerTree` 1, no regrowth, `woodPerTree` validation. |
| `tests/world/chopping.test.ts` | New Game worlds (D-073): same seed gives the same world and felled tiles after 4000 ticks; over 8000 ticks only trees change (to grass), every chopped wood unit is carried or built into a shelter, and felled trees stay within the `maxShelters` bound. |
| `tests/human/humans.test.ts` | Humans are reproducible from the seed; one of each archetype. |
| `tests/human/traits.test.ts` | Six archetypes; the first three stay neutral in `courage`, `generosity`, `patience`; schema 6 saves upgrade (D-064). `BALANCE_PRESET=normal\|hard npm run balance` measures New Game worlds; add `BALANCE_NO_WRAP=1` to give them hard edges (D-075). |
| `tests/social/sharing.test.ts` | Food sharing: who gets food, relationship changes on both sides, cooldown, off by default (D-069). |
| `tests/human/exploration.test.ts` | Vision radius, no world access in decisions, walking only on remembered tiles, discovery events. |
| `tests/human/search.test.ts` | `ai/search` finds the same paths as `grid.ts`. |
| `tests/human/planning.test.ts` | Leaves for far water early; does not leave while thirst is high. |
| `tests/human/survival.test.ts` | Priority rules, gather, eat, regrowth. `survivalBoundary.long.test.ts` is the knowledge boundary; `survival.long.test.ts` is the long run and archetype distance from home. |
| `tests/human/homeRange.test.ts` | Home range by curiosity and walking home when lonely (D-049). |
| `tests/human/wood.test.ts` | Chopping (D-073): rate, felling into grass, going on with the next tree, `treeToChop` order (chopped first, then `neighbors4` order), carry limit, no tree beside stops with no event, a walk stops once memory shows no tree beside the target, `gatherWoodPlan` (target id null), no human chops in the default 3-human world. |
| `tests/human/buildAnchors.test.ts` | T-043 C4a (A7): with `ai.buildWithoutReachableShelter` off, a human whose only shelter is far does not build (believed full or not); on, it builds beside its birthplace (`memory.origin`), else where it stands, in both cases; with the flag off a birthplace changes nothing; a near shelter with room still stops it, a near full one is still the anchor, still only when tired and not after a failed build, never at `maxShelters` known shelters, the plan builds near it; `validateConfig` rejects a non-boolean flag; a New Game world with the flag set never exceeds `maxShelters`; same seed same world. `toSimConfig` leaves the flag off (C4 PR 2, owner Q2). C4 PR 2 alarm: `alarmed` is true for `alarmTicks` (1 440) after a bite, false at exactly 1 440, never bitten or wolves off; alarmed, a shelter 29 steps away (beyond `maxShelterSteps` 25, within 50) is rested in and stops the wish to build; not alarmed it is out of reach; alarmed with no shelter in reach it builds beside its birthplace with the flag off; `maxShelters` known shelters still stop it. |
| `tests/simulation/wolves.test.ts` | T-043 C4 PR 2. Config: `wolves` needs `population`, every key an integer >= 1, absent from `DEFAULT_CONFIG`. Placement: 6 wolves `wolf-1..6` on distinct reachable grass outside shelters, Chebyshev >= 30 (wrap-aware) from every spawn; same seed same wolves; `rng`, `animalRng`, `nextId`, deer and humans equal to the world without wolves; off: no keys; too little room places fewer or none without a throw; the spawn mask folds across joined edges. Moves (on an open field, `wolfSystem` called directly): only on even ticks; chase at 6 steps with no draw, random at 7; nearest target, smaller id on a tie; chase across the joined edge; a wolf on the human's tile steps off then bites; bite effects (HP -30, `lastHarm`, `lastAttackedTick`, idle, event, experience, sated 720); not bitten: idle, walking to a shelter, the first rest tick, gathering, inside a solid shelter (entry tile; the wolf never enters it over 400 ticks), a deer beside it; 360-tick cooldown incl. exactly 360; sated until 720; two wolves one human: one bite; kill: cause `wolf`, record closed, `world.extinct` once; same tick: thirst death first, Creator `remove_human` first; an extinct world's wolves keep walking. |
| `tests/simulation/wolves.long.test.ts` | Over 2 000 New Game ticks wolves step at most one orthogonal tile, only on even ticks, only onto grass outside shelters; until the first bite (or 3 000 ticks) deer, `animalRng`, `rng` and the whole world equal the run without wolves, no hunt targets a wolf and no percept holds one; same seed same JSON after 3 000 ticks; a save at 1 500 ticks, loaded and run 1 500 more, equals an unbroken run. |
| `tests/human/build.test.ts` | Build sites (fit, order, determinism), building (work ticks, wood spent, memory, others learn by seeing, refused without wood, at `maxShelters`, on overlap), capacity 3 in id order, turned away rests outside, full memory kept, plans (`restPlan`, `buildAnchors`, `buildPlan`), crowded run: same seed same result, at most `maxShelters`, no overlap (D-062); failed build writes `buildFailedTick` and `blockedSites`, retry cooldown, blocked site skipped, old memory without the fields, `validateConfig` rejects wood capacity below build cost. With no shelter known (D-063): `buildAnchors` gives the human's position, wood first then a site near it, the shared-search site check picks the same site as plain routes; `homeShelter` is the nearest, ties to the smaller id, whatever the order learned; a walled pocket with more than 20 nearer sites does not hide a reachable site. |
| `tests/human/relationships.test.ts` | New meetings start neutral; relationship fields persist. |
| `tests/social/knowledge.test.ts` | What a speaker tells (with two shelters, the drinking spot nearest the home shelter), weighted choice, sharing and its determinism. |
| `tests/social/socialize.test.ts` | Invitation, decline, chase limit, conversation, interruption by critical needs, whole-sim social behavior. |
| `tests/app/store.test.ts` | Event buffer, selection and follow, snapshot content; `issue`, `check`, Creator tool mode and tile picking (D-078); snapshots held back while the clock runs, at most every 100 ms, while user actions and commands publish at once (D-076). |
| `tests/world/animals.test.ts` | Animals (D-067): off by default with no new world key, distinct reachable grass, same seed same deer, a run is otherwise unchanged, one grass step at a time outside shelters, save round trip and schema 8 load. |
| `tests/world/hunting.test.ts` | Hunting (D-071): a deer in view becomes food, the deer count stays and the taken one moves out of sight, nothing from a deer not adjacent, same seed same world. |
| `tests/world/noStartShelter.test.ts` | Worlds without a starting shelter (D-063): absent key means true, explicit true gives the same world, same seed same world, no shelter, distinct spawns on reachable grass off bushes in the region with every bush and lake shore (60 seeds), spawns spread over the map, near lakes and groves around the map centre, 30 humans, humans build their own shelters with the same result for the same seed. |
| `tests/app/saveGame.test.ts` | A saved world continues identically; corrupt, wrong-version and wrong-size saves are dropped; throwing storage; schema 3 saves get `inventory.wood` (D-061); schema 10 saves lose wood tree resources, remembered trees, the old config keys and a `gather_wood` activity but keep the wood carried, and felled tiles and `treeWood` round trip (D-073); built shelters and full memory round trip, schema 4 saves get the build config (D-062); a schema 5 save loads and a non-boolean `startingShelter` drops the save; a save without `startingShelter` loads as a world with a starting shelter, a New Game world without one round trips, `addTrees` puts its trees back around the map centre (D-063); a schema 11 save loads with hard edges, a joined New Game world round trips, the map's `wrap` follows the config and a non-boolean `wrap` drops the save (D-075); schema 13 adds an empty Creator log to saves 1 to 12 (also a joined schema 12 New Game save) and drops a malformed one (D-078). |
| `tests/simulation/golden.test.ts` | Hashes of seeded runs: V1 behaviour with knowledge off, a joined New Game world (D-075; one hash with the D-080 flags and one without, as older saves run; the Creator log is left out, D-078, so commands change nothing in a run that has none), and the default world (wood left out of the hash, D-061, with `woodPerTree` and `treeWood` added for D-073 and `wrap` for D-075, not retaken; retaken for D-062 with behaviour unchanged). The older New Game hashes delete `population`, `wolves` and the C4a flag from the config; a v2.2 New Game hash (population and wolves on, seeds 1 and 2, 3 000 ticks) was taken in T-043 C4 PR 2 and is now built without trait drift (`tests/simulation/v22Config.ts`, as are the other pinned v2.2 runs). A New Game hash with trait drift on (D-100, seeds 1 and 2, 3 000 ticks) covers the current world. |
| `tests/world/solidShelter.test.ts` | Solid shelters (D-080): door and entry tile, ring rule, walls and routes, humans inside hidden, building from the entry tile, same seed same world. |
| `tests/world/workSpots.test.ts` | One human per work tile (D-080): who holds a tile, walkers pass through, stepping aside, entry tile never held, long runs with no shared work tile (`workSpotsA.long` and `workSpotsB.long`; `workSpotsHelpers.ts` is shared). |
| `tests/rendering/animations.test.ts` | Pose and icon grids, which animation an activity plays, frame timing, facing and the progress bar (D-080). |
| `tests/rendering/dragTracker.test.ts` | Drag against click. |
| `tests/rendering/worldScene*.test.ts` | The Phaser calls of `WorldScene` against a fake (`fakePhaser.ts`, `sceneHarness.ts`): creation and drawing order, sprites, camera, input, hard edges and joined map. |
| `tests/rendering/art.test.ts` | Pixel grids use palette colours; picture choice; `changedTreeTiles` reports each felled tree tile once (D-073). |
| `tests/rendering/wrapView.test.ts` | Joined map drawing maths (D-075): one-tile interpolation and facing across the seam, copies a view needs, click distance across the seam. |

## Balance runs

Since D-100, `toSimConfig` turns trait drift on, so every harness that builds its world from it (the New Game harnesses below, including those headed v2.2) now measures the current game with drift. Their results recorded before D-100 were taken without it and are not directly comparable; to reproduce one, delete `sim.traitDrift` in the harness. `traitDrift.balance.ts` sets or deletes it per arm.

`tests/balance/` holds the balance harness (20 seeds × 10 000 ticks, about 5 minutes). It is not part of `npm test`: the file is `tests/balance/knowledge.balance.ts`, run by `npm run balance` (or `npm run balance:fast`, the same run split across processes, `BALANCE_SHARDS` sets how many) (config `vitest.balance.config.ts`). To save the numbers, set `BALANCE_OUT=file.json` (PowerShell: `$env:BALANCE_OUT='file.json'; npm run balance`; bash: `BALANCE_OUT=file.json npm run balance`). It is manual: no CI job runs it; add `BALANCE_OFF=1` for the V1 baseline (`knowledge.enabled` false). The balance run also checks M1 to M7 of `V2_KNOWLEDGE_TRANSFER.md` section 11.1 for the knowledge-on run. Add `BALANCE_NO_SHELTER=1` to measure New Game worlds without a starting shelter (D-063); those runs check only that no seed reaches 0, because the bands were measured with a starting shelter. The checks in `survival.long.test.ts` and `socialize.test.ts` are the fast subset. `tests/balance/shelterRest.balance.ts` (T-043 C4a) measures where New Game humans rest with `ai.buildWithoutReachableShelter` off and on; it is skipped unless `BALANCE_REST=1`, so `npm run balance` is unchanged. Set `BALANCE_PRESET`, `BALANCE_REST_FLAG=off|on`, `BALANCE_SEEDS`, `BALANCE_TICKS` (default 43 200) and `BALANCE_OUT`, and run it with `npx vitest run --config vitest.balance.config.ts tests/balance/shelterRest.balance.ts`. `tests/balance/births.balance.ts` (`BALANCE_BIRTHS=1`, same variables) counts births, failing birth clauses, fond-pair distance and shared shelter rest for the C4a birth diagnosis. Both C4a harnesses delete `wolves` from the config, so they still measure the flag alone. `tests/balance/wolves.balance.ts` (T-043 C4 PR 2, `BALANCE_WOLVES=1`, same variables, default seeds 0 to 4) runs a New Game world with wolves and the same seed without, alternating tick by tick in one process, and reports bites, deaths by cause, births on and off, tick time per living human on and off, the share of `wolfSystem` in the tick, and alarm effects counted from outside (a rest begun towards a shelter only the alarmed `restPlan` reaches; a build plan begun when only the alarmed `buildAnchors` wants one). Tests and harnesses built on `toSimConfig` that are not about wolves delete `sim.wolves`; `BALANCE_POPULATION_OFF=1` drops wolves too, since they need population.

### v2.2 balance runs

The three v2.2 harnesses are skipped unless their own gate variable is set, so `npm run balance` is unchanged. None has an npm script. Run one with:

```text
BALANCE_GENERATIONS=1 BALANCE_PRESET=normal BALANCE_SEEDS=0-19 BALANCE_OUT=part.json npx vitest run --config vitest.balance.config.ts tests/balance/generations.balance.ts
```

PowerShell: `$env:BALANCE_GENERATIONS='1'; $env:BALANCE_SEEDS='0-19'; npx vitest run --config vitest.balance.config.ts tests/balance/generations.balance.ts`. Run M8 timing alone, with no other process running.

| File | Gate | What it measures |
|---|---|---|
| `tests/balance/generations.balance.ts` | `BALANCE_GENERATIONS=1` | A New Game world with population, generations and wolves on. Reports the M3 to M6 and M8 figures of `V2_POPULATION_GENERATIONS.md` section 15: generation 3 reached, grown children, extinction, population at tick 100 800, and tick time at the cap. |
| `tests/balance/wolves.balance.ts` | `BALANCE_WOLVES=1` | The same seed with and without wolves, run in one process and alternated tick by tick. Reports bites, deaths by cause, births, tick time per human, the share of `wolfSystem` in a tick, and the alarm effects (a rest or a build begun only because of an alarm). |
| `tests/balance/births.balance.ts` | `BALANCE_BIRTHS=1` | Birth counts, the birth clauses B1 to B7 that fail, the distance of fond pairs, and shared shelter rest (the C4a birth diagnosis). Wolves are removed unless `BALANCE_KEEP_WOLVES=1`. |

Variables read by these three files:

- `BALANCE_PRESET`: `normal` (default) or `hard`, read by all three.
- `BALANCE_SEEDS`: a range such as `0-19` or a list such as `1,3`; default `0-19` in `generations` and `births`, `0-4` in `wolves`.
- `BALANCE_TICKS`: default 43 200, read by all three (M6 uses 100 800).
- `BALANCE_OUT`: writes the JSON summary to that file, read by all three.
- `BALANCE_STOP_AFTER_CAP=n`: stops a run n ticks after the population is within 2 of `maxPopulation` (M8), `generations.balance.ts` only.
- `BALANCE_KEEP_WOLVES=1`: keeps wolves in the births run, `births.balance.ts` only.
- `BALANCE_REST_FLAG`: `on` (default) or `off` for `ai.buildWithoutReachableShelter`, `births.balance.ts` only.
- `BALANCE_FROM`: a file of part-result paths, one per line; writes the summary of those parts without running, `wolves.balance.ts` only.
- `BALANCE_SKIP_OFF=1`: runs the wolf-on arm only, `wolves.balance.ts` only.
- `BALANCE_WOLF_COUNT`, `BALANCE_WOLF_DAMAGE`, `BALANCE_WOLF_SATED`, `BALANCE_WOLF_COOLDOWN`: override the wolf count, bite damage, sated ticks and bite cooldown for the wolf-on world, `wolves.balance.ts` only.

Measured results, short form (`normal` preset, from the "Step D2 measurements" and section 12 "Step D measurements" of `V2_POPULATION_GENERATIONS.md`):

| # | Criterion | Result | Status |
|---|---|---|---|
| M1 | Golden hashes unchanged | Not recorded in the D2 section; covered by `tests/simulation/golden.test.ts` | Check with `npm test` |
| M2 | Balance without v2.2 identical to the base commit | Identical (base `592e640`) | Pass |
| M3 | Generation 3 within 57 600 ticks (amended from 43 200), 20 seeds, at least 15 | 16 of 20. Within 43 200 ticks: 13 of 20 | Pass (amended) |
| M4 | Grown children, at least 60% | 226 of 226 (100%) | Pass |
| M5 | Extinct by tick 43 200, at most 2 of 20 | 0 of 20 | Pass |
| M6 | Alive at tick 100 800, at least 4 of 5 seeds | 4 of 5 (seed 2 extinct at tick 80 840) | Pass, at the limit |
| M7 | Wolves (amended in step D): at least one bite in at least 15 of 20 seeds | 18 of 20 seeds bitten (67 bites, base run). Wolf-death band dropped. 27 of 56 bitten humans planned an alarm shelter build (per-seed count not recorded) | Pass (bite criterion) |
| M8 | Tick time and save size at the population cap (targets: mean 10 ms, p99 25 ms, save 3 MB) | Save 1.05 to 1.26 MB. Mean 4 to 10 ms. p99 26.8 and 28.2 ms (seed 1), 31.1 and 11.6 ms (seed 3) | Not clearly met; separate performance task |
| M9 | Manual owner check: births, deaths, wolves, Inspector, Creator add and remove, extinct banner, Thai texts | Pending | Owner |

`tests/balance/tickCost.balance.ts` (T-061 step 1, `BALANCE_COST=1`) reports mean and p99 tick time, save size (JSON and gzip) and the humans alive for New Game worlds with 30 and 50 founders, against the gate of `V3_COMMUNITIES.md` section 11. Defaults: seeds 1-5, preset `normal`, ticks 3000 to 6000; override with `BALANCE_SEEDS`, `BALANCE_HUMANS`, `BALANCE_PRESET`, `BALANCE_FROM_TICK`, `BALANCE_TICKS`, `BALANCE_OUT`. The gate is printed, not asserted. Run it alone on a quiet machine. `tickCost.test.ts` (part of `npm test`) proves the timed run makes the same world as `tick()`.

`tests/app/saveCommunities.test.ts` (T-061 step 5): the `communities` block is off by default, its values are validated, a group and a second-hand fact survive a save, a schema 22 save loads and runs the same, and a malformed or unexpected group drops the save.

`tests/social/groups.test.ts` (T-061 step 6): every row of the table in `V3_COMMUNITIES.md` section 4, the exchange of member lists, disagreement, lapse, leaving (lost, cold, moved), death and removal of a member, and the hook after a conversation. `tests/simulation/communities.test.ts`: group ids are unique, same seed same world also across a save, a replay with Creator commands, and a world with communities on but settling and relaying off equals the one with it off apart from the beliefs and group events.

`tests/social/relay.test.ts` (T-061 step 7): `V3_COMMUNITIES.md` section 6: choice and confidence of a relayed fact, one hop, members only, silence after holding back, no affinity and no random draw, direct before second-hand in storage and eviction, and the `secondHand` flag on both events.

`tests/simulation/settle.test.ts` (T-061 step 8): `V3_COMMUNITIES.md` section 5: home shelter and home area around the group home, an unseen or built-over tile, unchanged when settling is off, the build anchor and the water spot told.

`tests/ui/communityView.test.ts` (T-061 step 9): the group summary and its count of stale beliefs, the view changes nothing and no other simulation module imports it, the snapshot with communities on and off, and the new text of the group list, the group belief section and the Knowledge tab, each rendered alone (their wiring into World Status and the Inspector has no test). `tests/app/store.test.ts` covers the camera request for a group, `tests/rendering/focusFrames.test.ts` the frames on its members.

`tests/balance/communities.balance.ts` (T-061 step 10) measures `V3_COMMUNITIES.md` section 12, rows C2 to C8 and C10, one process per world through `tools/communities.mjs`; `tests/balance/communitiesCost.balance.ts` measures C9. Both are env-gated and do not run in `npm test`; the headers say how to run them. Seeds 200 to 279 need `BALANCE_GATE=1`. `tests/balance/communities.test.ts` tests the metric and verdict functions and that observing does not change a world. Since D-115 every other harness that builds a New Game config (`tests/balance`) runs with communities on, so numbers recorded before it do not repeat exactly.

## Known limitations

- Slowest cases (full run): long run 61 s of a 600 s limit; knowledge boundary 33 s of 120 s; socialize whole-sim 33 s of 120 s.
- Three cases with the 20 s default limit use 58 to 69% of it under full-suite load (about 40% alone): `relationships` first meeting, `tick` determinism, `exploration` walks-only. They can time out on a heavily loaded machine.
- Not covered by automated tests: the pixels WorldScene draws (its Phaser calls are tested against a fake) and the click wiring of the Save, New world and Follow buttons. They are checked by hand in a browser. The pure rendering helpers (`tests/rendering`) and the markup of the Inspector, Event Log, World Status and Creator panels (`tests/ui/render.test.ts`) are tested.
- The build warns that the Phaser chunk is over 500 kB.
- M8 (v2.2): on this machine the p99 tick time at the population cap is above 25 ms (seed 1: 26.8 and 28.2 ms; seed 3: 31.1 ms in one of two runs). The mean reaches about 10 ms. The cost sits in `decisionSystem` (`V2_POPULATION_GENERATIONS.md` section 2.3). This is a separate performance task outside v2.2. Measurements depend on machine load and vary up to 2x between runs.
- The population cap (`maxPopulation`) is 50 in New Game worlds (D-111). The 60-human targets from C0 were not measured again, and balance runs made before D-111 used a cap of 30.
- About 15% of `normal` seeds (3 of 20 in the D2 run) stay at two generations and may die out. Raising the founder count would reduce this, but it would change the golden hashes and every measurement, so it was not done.
- M9 (owner manual check of births, deaths, wolves, Inspector, Creator add and remove, the extinct banner and Thai texts) is pending and is not covered by any automated test.
