# Modules

What each module does in V1. The design and the reasons are in `ARCHITECTURE.md`; numbers are in `src/simulation/engine/config.ts`. Layer rules: `shared` imports nothing; `simulation` imports `shared`; `rendering` and `ui` import only `shared` and simulation types and selectors; `app` wires everything. `tests/architecture/layers.test.ts` enforces this.

## `src/shared`

| File | Role |
|---|---|
| `rng/rng.ts` | Seeded PRNG with serializable state; `deriveSeed` makes sub-seeds by label. |
| `utils/grid.ts` | Tile positions, neighbours, 8-direction steps without corner cutting (D-042). |
| `utils/noise.ts` | Seeded value noise for terrain. |

## `src/simulation`

| Module | Role |
|---|---|
| `engine/types.ts` | `WorldState`, `Human`, `SimEvent`, `Command` and the other shared types. |
| `engine/config.ts` | `DEFAULT_CONFIG`: map size, rates, thresholds, radii, social and AI tuning. |
| `engine/systems/animals.ts`, `world/animals.ts` | Deer: placement and wandering, own random stream; off unless `config.animals.enabled` (D-067). |
| `ai/hunt.ts`, `world/hunting.ts` | Deciding to hunt, and taking a deer in the action phase (D-071). |
| `engine/createWorld.ts` | Builds a world from a seed: map, resources, structures, humans. Wood lives in the `tree` terrain tiles (D-073), so there are no wood resources. With `startingShelter` false there is no shelter, the map centre is the base and humans spawn anywhere (D-063). |
| `engine/tick.ts` | `tick(state, commands?)` applies commands, runs the systems below in a fixed order and returns events. |
| `engine/commands.ts` | `validateCommand` and `applyCommands`: the only way the world is changed from outside; records each applied command in `world.creator` (V2.1, D-074). |
| `world/base.ts` | The base tile and the cached region reachable from it, where position commands are accepted; dropped when a tree is felled. |
| `engine/systems/needs.ts` | Drains needs; sets critical status and the starving penalty (D-008). |
| `engine/systems/perception.ts` | Runs `perceive` for each human. |
| `engine/systems/memory.ts` | Writes percepts into memory. |
| `engine/systems/decision.ts` | Chooses a new activity for humans that need one. |
| `engine/systems/action.ts` | Advances each activity one step: move, gather, chop wood (`treeToChop`, D-073), eat, drink, rest (shelter capacity), converse, build (D-062), share food (`social/sharing.ts`; decision in `ai/share.ts`, D-069). |
| `engine/systems/answers.ts` | Holds a decline for one tick and writes it in the action phase (D-046). |
| `engine/systems/resources.ts` | Regrows food (D-010). Felled trees do not regrow (D-073). |
| `world/terrain.ts`, `structures.ts`, `validate.ts` | Terrain, lakes, shelter and groves; `worldAnchor` and `placeSpawnCluster` for worlds without a starting shelter (D-063, D-065); build sites (`buildSites`, `siteFits`, `blockArea`, D-062); reachability check and path carving. |
| `world/trees.ts` | `woodLeft` and `chopTree`: wood in a `tree` tile, partial wood in the sparse `WorldState.treeWood`, a felled tree becomes grass (D-073). |
| `human/createHumans.ts` | Explorer, Settler and Social with seeded secondary traits. |
| `human/activity.ts`, `movement.ts` | Activity kinds and interpolated tile movement. |
| `perception/perceive.ts` | Percepts inside the vision radius. |
| `memory/memory.ts` | Location, social and experience memory; `HeardFact` and `Memory.heard`. |
| `memory/heard.ts` | Pure hearsay functions: key, confidence, store, confirm, refute, forget. |
| `ai/decide.ts` | Entry point; gets `DecisionInput`, never the world (knowledge boundary). |
| `ai/priority.ts` | Priority rules for critical needs. |
| `ai/utility.ts` | Utility AI for ordinary activities, including walking home when lonely (D-049). |
| `ai/explore.ts` | Frontier choice with the home range by curiosity (D-049) and roaming (D-035). |
| `ai/search.ts`, `targets.ts` | Path search over remembered tiles; choice of food, water and shelter targets (skipping shelters believed full); `treeRoute` (remembered grass beside a remembered `tree` tile, via `besideTile` in `ai/explore.ts`) and `gatherWoodPlan` (D-073); `buildAnchors` and `buildPlan` (D-062; a human that knows no shelter builds beside its position, D-063). `ai/explore.ts` `homeShelter` picks the home shelter: nearest centre, ties to the smaller id (D-063). |
| `ai/social.ts` | Partner choice and the answer to an invitation (D-045, D-046). |
| `social/knowledge.ts` | Which fact each side tells, and storing it in the listener. |
| `social/conversation.ts`, `affinity.ts`, `pairs.ts` | Invitation, chase, conversation and affinity changes. |
| `selectors.ts`, `worldStatus.ts` | Read-only views for UI and rendering; world totals. |

## `src/rendering`

| File | Role |
|---|---|
| `scenes/WorldScene.ts` | One Phaser scene: terrain as a tilemap layer built once, with felled trees redrawn as grass once per tick (`changedTreeTiles`, D-073), bush, shelter and human sprites, draggable camera, click to select or to use the active Creator tool, tile highlight, camera follow. Reads snapshots and calls the `WorldView` store methods. |
| `scenes/DragTracker.ts` | Tells a drag from a click. |
| `scenes/tileAt.ts` | World coordinates to tile position, or null outside the map. |
| `art/pixels.ts` | Pixel grids drawn in code: water, rock, berries, stump and humans. |
| `art/sprites.ts` | Which tile or frame to show; `changedTreeTiles` finds tree tiles felled since the last call (D-073). |
| `art/textures.ts` | Builds the tile atlas and each human's walk sheet. |

## `src/ui`

React panels: `HumanInspector`, `CreatorPanel` (tools, refusal reason, bush, need and trait editors), `WorldStatus`, `EventLog`, `TimeControls`, shared `Panel`, plus `labels.ts` (names for display) and `time.ts` (tick to clock text). They read snapshots and call store methods; a change to the world goes only through a Creator command.

## `src/app`

| File | Role |
|---|---|
| `main.tsx`, `App.tsx` | Page, panel layout, Phaser start, autosave timer. |
| `store.ts` | `SimulationStore`: owns `WorldState`, clock, event buffer (200), selection, follow, speed, Creator tool mode and `issue`/`check`; React reads it through `useSyncExternalStore`. |
| `SimulationClock.ts` | Real time to ticks; pause, 1× to 32×, burst cap, `alpha` for interpolation. |
| `saveGame.ts` | Save and load of `WorldState` in `localStorage` (D-050). |
