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
| `tests/human/buildAnchors.test.ts` | T-043 C4a (A7): with `ai.buildWithoutReachableShelter` off, a human whose only shelter is far does not build (believed full or not); on, it builds beside its birthplace (`memory.origin`), else where it stands, in both cases; with the flag off a birthplace changes nothing; a near shelter with room still stops it, a near full one is still the anchor, still only when tired and not after a failed build, never at `maxShelters` known shelters, the plan builds near it; `validateConfig` rejects a non-boolean flag; a New Game world with the flag set never exceeds `maxShelters`; same seed same world. `toSimConfig` leaves the flag off until C4 PR 2. |
| `tests/human/build.test.ts` | Build sites (fit, order, determinism), building (work ticks, wood spent, memory, others learn by seeing, refused without wood, at `maxShelters`, on overlap), capacity 3 in id order, turned away rests outside, full memory kept, plans (`restPlan`, `buildAnchors`, `buildPlan`), crowded run: same seed same result, at most `maxShelters`, no overlap (D-062); failed build writes `buildFailedTick` and `blockedSites`, retry cooldown, blocked site skipped, old memory without the fields, `validateConfig` rejects wood capacity below build cost. With no shelter known (D-063): `buildAnchors` gives the human's position, wood first then a site near it, the shared-search site check picks the same site as plain routes; `homeShelter` is the nearest, ties to the smaller id, whatever the order learned; a walled pocket with more than 20 nearer sites does not hide a reachable site. |
| `tests/human/relationships.test.ts` | New meetings start neutral; relationship fields persist. |
| `tests/social/knowledge.test.ts` | What a speaker tells (with two shelters, the drinking spot nearest the home shelter), weighted choice, sharing and its determinism. |
| `tests/social/socialize.test.ts` | Invitation, decline, chase limit, conversation, interruption by critical needs, whole-sim social behavior. |
| `tests/app/store.test.ts` | Event buffer, selection and follow, snapshot content; `issue`, `check`, Creator tool mode and tile picking (D-078); snapshots held back while the clock runs, at most every 100 ms, while user actions and commands publish at once (D-076). |
| `tests/world/animals.test.ts` | Animals (D-067): off by default with no new world key, distinct reachable grass, same seed same deer, a run is otherwise unchanged, one grass step at a time outside shelters, save round trip and schema 8 load. |
| `tests/world/hunting.test.ts` | Hunting (D-071): a deer in view becomes food, the deer count stays and the taken one moves out of sight, nothing from a deer not adjacent, same seed same world. |
| `tests/world/noStartShelter.test.ts` | Worlds without a starting shelter (D-063): absent key means true, explicit true gives the same world, same seed same world, no shelter, distinct spawns on reachable grass off bushes in the region with every bush and lake shore (60 seeds), spawns spread over the map, near lakes and groves around the map centre, 30 humans, humans build their own shelters with the same result for the same seed. |
| `tests/app/saveGame.test.ts` | A saved world continues identically; corrupt, wrong-version and wrong-size saves are dropped; throwing storage; schema 3 saves get `inventory.wood` (D-061); schema 10 saves lose wood tree resources, remembered trees, the old config keys and a `gather_wood` activity but keep the wood carried, and felled tiles and `treeWood` round trip (D-073); built shelters and full memory round trip, schema 4 saves get the build config (D-062); a schema 5 save loads and a non-boolean `startingShelter` drops the save; a save without `startingShelter` loads as a world with a starting shelter, a New Game world without one round trips, `addTrees` puts its trees back around the map centre (D-063); a schema 11 save loads with hard edges, a joined New Game world round trips, the map's `wrap` follows the config and a non-boolean `wrap` drops the save (D-075); schema 13 adds an empty Creator log to saves 1 to 12 (also a joined schema 12 New Game save) and drops a malformed one (D-078). |
| `tests/simulation/golden.test.ts` | Hashes of seeded runs: V1 behaviour with knowledge off, a joined New Game world (D-075; one hash with the D-080 flags and one without, as older saves run; the Creator log is left out, D-078, so commands change nothing in a run that has none), and the default world (wood left out of the hash, D-061, with `woodPerTree` and `treeWood` added for D-073 and `wrap` for D-075, not retaken; retaken for D-062 with behaviour unchanged). |
| `tests/world/solidShelter.test.ts` | Solid shelters (D-080): door and entry tile, ring rule, walls and routes, humans inside hidden, building from the entry tile, same seed same world. |
| `tests/world/workSpots.test.ts` | One human per work tile (D-080): who holds a tile, walkers pass through, stepping aside, entry tile never held, long runs with no shared work tile (`workSpotsA.long` and `workSpotsB.long`; `workSpotsHelpers.ts` is shared). |
| `tests/rendering/animations.test.ts` | Pose and icon grids, which animation an activity plays, frame timing, facing and the progress bar (D-080). |
| `tests/rendering/dragTracker.test.ts` | Drag against click. |
| `tests/rendering/art.test.ts` | Pixel grids use palette colours; picture choice; `changedTreeTiles` reports each felled tree tile once (D-073). |
| `tests/rendering/wrapView.test.ts` | Joined map drawing maths (D-075): one-tile interpolation and facing across the seam, copies a view needs, click distance across the seam. |

## Balance runs

`tests/balance/` holds the balance harness (20 seeds × 10 000 ticks, about 5 minutes). It is not part of `npm test`: the file is `tests/balance/knowledge.balance.ts`, run by `npm run balance` (or `npm run balance:fast`, the same run split across processes, `BALANCE_SHARDS` sets how many) (config `vitest.balance.config.ts`). To save the numbers, set `BALANCE_OUT=file.json` (PowerShell: `$env:BALANCE_OUT='file.json'; npm run balance`; bash: `BALANCE_OUT=file.json npm run balance`). It is manual: no CI job runs it; add `BALANCE_OFF=1` for the V1 baseline (`knowledge.enabled` false). The balance run also checks M1 to M7 of `V2_KNOWLEDGE_TRANSFER.md` section 11.1 for the knowledge-on run. Add `BALANCE_NO_SHELTER=1` to measure New Game worlds without a starting shelter (D-063); those runs check only that no seed reaches 0, because the bands were measured with a starting shelter. The checks in `survival.long.test.ts` and `socialize.test.ts` are the fast subset. `tests/balance/shelterRest.balance.ts` (T-043 C4a) measures where New Game humans rest with `ai.buildWithoutReachableShelter` off and on; it is skipped unless `BALANCE_REST=1`, so `npm run balance` is unchanged. Set `BALANCE_PRESET`, `BALANCE_REST_FLAG=off|on`, `BALANCE_SEEDS`, `BALANCE_TICKS` (default 43 200) and `BALANCE_OUT`, and run it with `npx vitest run --config vitest.balance.config.ts tests/balance/shelterRest.balance.ts`. `tests/balance/births.balance.ts` (`BALANCE_BIRTHS=1`, same variables) counts births, failing birth clauses, fond-pair distance and shared shelter rest for the C4a birth diagnosis.

## Known limitations

- Slowest cases (full run): long run 61 s of a 600 s limit; knowledge boundary 33 s of 120 s; socialize whole-sim 33 s of 120 s.
- Three cases with the 20 s default limit use 58 to 69% of it under full-suite load (about 40% alone): `relationships` first meeting, `tick` determinism, `exploration` walks-only. They can time out on a heavily loaded machine.
- Rendering, React panels and the Save, New world and Follow buttons have no automated test. They are checked by hand in a browser.
- The build warns that the Phaser chunk is over 500 kB.
