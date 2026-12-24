# Modules

What each module does in V1. The design and the reasons are in `ARCHITECTURE.md`; numbers are in `src/simulation/engine/defaultConfig.ts` and `featureConfigs.ts`. Layer rules: `shared` imports nothing; `simulation` imports `shared`; `rendering` and `ui` import only `shared` and simulation types and selectors; `app` wires everything. `tests/architecture/layers.test.ts` enforces this.

## `src/shared`

| File | Role |
|---|---|
| `rng/rng.ts` | Seeded PRNG with serializable state; `deriveSeed` makes sub-seeds by label. |
| `utils/grid.ts` | Tile positions, neighbours (`neighbors4`, `besideValue`), 8-direction steps without corner cutting (D-042), distances (`distance`, `manhattan`, `distanceSquared`, `axisDelta`). The one place for neighbour and distance maths; on a joined map (`GridSize.wrap`, D-075) everything goes across the seam. |
| `utils/gridDistance.ts`, `gridTypes.ts` | The distance maths and the `TilePos` and `GridSize` types; `grid.ts` re-exports them. |
| `utils/noise.ts` | Seeded value noise for terrain; `periodicNoise` repeats every map width for a joined map (D-075). |

## `src/simulation`

| Module | Role |
|---|---|
| `engine/types.ts` | `WorldState`, `Human`, `SimEvent`, `Command` and the other shared types. |
| `engine/config.ts` | The one import path for configuration; re-exports the modules below. |
| `engine/defaultConfig.ts` | `DEFAULT_CONFIG`: map size, rates, thresholds, radii, social and AI tuning. |
| `engine/featureConfigs.ts` | Config of the optional features and their values: population, shelter access, trait drift, wolves. `WOLF_CONFIG`: wolf count, move interval, sense radius, spawn distance, bite cooldown, sated and alarm times (T-043 C4). Wolves are off in `DEFAULT_CONFIG`; New Game turns them on with population. |
| `engine/simConfigTypes.ts` | `SimConfig` and the types of its blocks. |
| `engine/configValidation.ts` | `validateConfig`. |
| `engine/systems/animals.ts`, `world/animals.ts` | Deer: placement and wandering, own random stream; off unless `config.animals.enabled` (D-067). |
| `engine/systems/wolves.ts`, `world/wolves.ts` | Wolves (T-043 C4, `config.wolves`, off in `DEFAULT_CONFIG`). `nearSpawns` and `placeWolves` put each wolf at least `minSpawnDistance` (Chebyshev, across joined edges) from every spawn, on distinct reachable grass outside shelters, with their own stream. `wolfSystem` acts on every `moveEveryTicks` tick, in id order: a wolf that is not sated and stands beside a human resting outdoors bites it (`population.hp.wolfDamage`, `lastAttackedTick`, alarm); otherwise it chases a human within `senseRadius` or wanders. A bite sates the wolf for `satedTicks`; a human is not bitten again for `humanCooldownTicks`. |
| `world/rest.ts` | `isResting`: when a deer or a wolf is in the resting part of its cycle, from the tick and its id (D-113). `isWolfAsleep` in `systems/wolves.ts` adds that a hungry wolf with prey in reach is awake; the renderer asks `isAsleep` in `selectors.ts`. |
| `ai/hunt.ts`, `world/hunting.ts` | Deciding to hunt, and taking a deer in the action phase (D-071). |
| `engine/createWorld.ts` | Builds a world from a seed: map, resources, structures, humans. Wood lives in the `tree` terrain tiles (D-073), so there are no wood resources. With `startingShelter` false there is no shelter, the map centre is the base and humans spawn anywhere (D-063). |
| `engine/tick.ts` | `tick(state, commands?)` applies commands, runs the systems below in a fixed order and returns events. |
| `engine/commands.ts` | `validateCommand` and `applyCommands`: the only way the world is changed from outside; records each applied command in `world.creator` (V2.1, D-078). Includes the population commands `add_human` (a new adult, C3b) and `remove_human` (the human dies with cause `removed`). |
| `world/base.ts` | The base tile and the cached region reachable from it, where position commands are accepted; dropped when a tree is felled. |
| `engine/systems/needs.ts` | Drains needs; sets critical status and the starving penalty (D-008). |
| `engine/systems/perception.ts` | Runs `perceive` for each human. |
| `engine/systems/memory.ts` | Writes percepts into memory. |
| `engine/systems/community.ts` | `communitySystem`: the daily group review of each human that is due, directly after memory; returns at once without `config.communities` (D-104). |
| `engine/systems/decision.ts` | Chooses a new activity for humans that need one. |
| `engine/systems/action.ts` | Advances each activity one step: move, gather, chop wood (`treeToChop`, D-073), eat, drink, rest (shelter capacity), converse, build (D-062), share food (`social/sharing.ts`; decision in `ai/share.ts`, D-069). With `exclusiveSpots` it builds `WorkSpots` once per tick and lets them stop a walker before a held tile and move a newcomer off one (D-080). |
| `engine/systems/resourceWork.ts`, `restWork.ts`, `buildWork.ts` | The steps of `action.ts`: drink, gather and chop wood; rest and entering a shelter; build. |
| `world/workSpots.ts` | One human per work tile (D-080, T-042 P5), off unless `config.exclusiveSpots`. `holdsSpot`: a human working with an empty path (drink, gather, gather wood, eat, rest outside, socialize, converse, share food, hunt, build). `WorkSpots`, rebuilt every action phase and never saved: the earliest activity on a tile keeps it (ties to the smaller id); a walker's last step onto a held tile or a solid shelter's entry tile is not taken (it goes idle); a newcomer on a held or entry tile steps to the first free neighbour (`neighbors4` order), and a gatherer or builder pushed off stops. Deer and humans resting in a shelter are not counted. |
| `world/bushes.ts` | Solid food bushes (D-082), off unless `config.solidBushes`: where a bush fits (8 grass tiles round it), clearing that ring at world generation, stamping the `bush` tile. |
| `engine/systems/answers.ts` | Holds a decline for one tick and writes it in the action phase (D-046). |
| `engine/systems/resources.ts` | Regrows food (D-010). Felled trees do not regrow (D-073). |
| `world/terrain.ts`, `validate.ts` | Terrain; reachability check and path carving. |
| `world/structures.ts` | The one import path for placing things at world generation; re-exports `lakes.ts` (lakes and shores), `groves.ts` (food groves), `spawns.ts` (`placeSpawns`, and `placeSpawnCluster` for worlds without a starting shelter, D-063, D-065) and `sites.ts` (`buildSites`, `siteFits`, `blockArea`, D-062). `sampleTile.ts` draws a random tile for them. |
| `world/trees.ts` | `woodLeft` and `chopTree`: wood in a `tree` tile, partial wood in the sparse `WorldState.treeWood`, a felled tree becomes grass (D-073). |
| `human/createHumans.ts` | Explorer, Settler and Social with seeded secondary traits. |
| `human/population.ts` | Sex, age, lifespan and life record of the founders in a population world (v2.2, T-043). `addAdult` makes the human of the Creator's `add_human` (C3b). |
| `human/birth.ts` | `birthSystem` (v2.2 C2, T-043): runs after the actions; a woman and a man who meet B1 to B7 of D-081 (adult, affinity >= `birthAffinity` both ways, Manhattan distance <= `birthDistance`, not resting in a shelter, no critical hunger or thirst, cooldown, not kin: parent, child, grandparent, sibling) have a child at once. The child gets sex, lifespan and trait noise from the population stream, the nearest archetype label and a record; `nearestArchetype` is in `createHumans.ts`. |
| `human/kin.ts` | `areKin(records, a, b)` and `hasLivingKin` (SHELTER_ACCESS.md): parent, grandparent, sibling and co-parent, read from `population.records` so the dead count. |
| `world/shelterAccess.ts` | `createShelterAccess(world)` (null unless `config.shelterAccess`): who may rest in a shelter (builder, kin, a guest, or anyone once the family is dead), who may grant (`mayGrant`, `hostsOf`), with one co-parent index per object; `barredShelterIds` feeds `DecisionInput.barredShelters`, and `hostsOf` feeds `DecisionInput.shelterHosts`. |
| `social/shelterRequest.ts` | `answerShelterRequest`: the host's grant or refusal when a request conversation completes (SHELTER_ACCESS.md 9.3). |
| `ai/askShelter.ts` | `askTargets`: hosts in view to ask for leave to rest in a barred shelter (SHELTER_ACCESS.md 9.5). |
| `human/life.ts` | `lifeSystem` (v2.2 C3a, T-043): after `needsSystem`, before perception. Old age at `lifespan`; HP drains at zero hunger or thirst and regenerates otherwise. `removeHuman(world, id, cause, events)` interrupts the conversation, closes the record, emits `human.died` and, for the last one, `world.extinct`. |
| `human/activity.ts`, `movement.ts` | Activity kinds and interpolated tile movement. |
| `perception/perceive.ts` | Percepts inside the vision radius. With `exclusiveSpots`, `SeenHuman.busy` marks a human holding its tile (D-080). |
| `memory/memory.ts` | Location, social and experience memory; `HeardFact` and `Memory.heard`. |
| `memory/heard.ts` | Pure hearsay functions: key, confidence, store, confirm, refute, forget. |
| `memory/groupBelief.ts` | `GroupBelief`, the type of `Memory.group`: the group one human believes it is in (D-104). Read and written by `ai/groupChoice.ts` and `social/groups.ts`. |
| `memory/tileStats.ts` | Cached counts of known and water tiles in memory; every memory tile write goes through `writeTile`. Not serialized. |
| `memory/tileIndex.ts` | Byte maps derived from remembered tiles, read by searches; kept current by `writeTile`. Not serialized. |
| `ai/decide.ts` | Entry point; gets `DecisionInput`, never the world (knowledge boundary). |
| `ai/priority.ts` | Priority rules for critical needs. |
| `ai/utility.ts` | Utility AI for ordinary activities, including walking home when lonely (D-049). |
| `ai/explore.ts` | Frontier choice with the home range by curiosity (D-049) and roaming (D-035). |
| `ai/search.ts`, `sharedSearch.ts`, `routes.ts` | Path search over remembered tiles; one search shared within a decision; routes that keep off held tiles (`avoidTiles`). |
| `ai/targets.ts` | The one import path for target choice; re-exports the modules below. |
| `ai/resourceTargets.ts`, `shelterTargets.ts`, `buildTargets.ts`, `explorePlan.ts`, `begin.ts` | Choice of food, water, wood and shelter targets (skipping shelters believed full), build sites and exploring; `begin` makes an activity. `treeRoute` (remembered grass beside a remembered `tree` tile, via `besideTile` in `ai/explore.ts`) and `gatherWoodPlan` (D-073); `buildAnchors` and `buildPlan` (D-062; a human that knows no shelter builds beside its position, D-063). With `exclusiveSpots`, `avoidTiles` (busy tiles in view and remembered solid shelter entry tiles) keeps water, food, wood, approach and build goals off tiles someone works on; water and food fall back to a busy spot when no other is known, so the human waits beside it (D-080). `ai/explore.ts` `homeShelter` picks the home shelter: nearest centre, ties to the smaller id (D-063). |
| `ai/social.ts` | Partner choice and the answer to an invitation (D-045, D-046). |
| `social/knowledge.ts` | Which fact each side tells, and storing it in the listener. |
| `ai/groupChoice.ts` | Pure group decisions of one human from its own memory and what the other side says aloud (`GroupTalk`): `chooseGroup` (found, split, join, welcome, none), which named members to believe, which lapse, and why it leaves (D-104). |
| `social/groups.ts` | Applies group changes to `Memory.group` when both sides chose them: `afterConversation` (called by `endConversation` after a completed conversation) and `reviewGroup`. No list of groups exists, no random draw is made (D-103). |
| `social/conversation.ts`, `affinity.ts`, `pairs.ts` | Invitation, chase, conversation and affinity changes. |
| `selectors.ts`, `worldStatus.ts` | Read-only views for UI and rendering (`listWolves` among them); world totals, including the wolf count when wolves are on. |

## `src/rendering`

| File | Role |
|---|---|
| `scenes/WorldScene.ts` | The one Phaser scene. Builds its parts and runs them each frame: terrain as a tilemap layer built once, with felled trees redrawn as grass once per tick (`changedTreeTiles`, D-073), bush and shelter sprites, shelter counts, draggable camera, click to select or to use the active Creator tool, tile highlight, camera follow and focus frame. With hard edges the camera stays inside the map; on a joined map (D-075) it has no bounds. Zoom is a whole level, 1 to 4 (D-078). Clicks and the highlight take the pointer from the main camera. Re-exports `WorldView` and `TILE_PIXELS`. |
| `scenes/worldView.ts` | `WorldView` (what the scene needs from the app), `TILE_PIXELS` and the drawing depths. |
| `scenes/mapPixels.ts` | Tile to pixel maths: tile centre, map size, folding onto a joined map, interpolation between ticks. |
| `scenes/CopyCameras.ts` | On a joined map (D-075) the main camera's scroll is folded back onto the map every frame and extra cameras draw the copies beside it (terrain cameras first, then object cameras, so no copy's terrain covers a sprite). `track` keeps other objects out of the terrain cameras. Copy cameras the view does not reach are hidden. |
| `scenes/CreatureSprites.ts` | The sprites of one kind of animal, deer or wolves. |
| `scenes/TerrainLayer.ts` | The ground tilemap, built once; redraws felled trees. |
| `scenes/HumanSprites.ts` | Human sprites with activity icon and progress bar, the selection ring and follow, and click selection of a human. |
| `scenes/wrapView.ts` | Pure maths for a joined map (D-075): folding, the short way round for interpolation and facing, how many copies a view needs and which of them it reaches, click distance. |
| `scenes/DragTracker.ts` | Tells a drag from a click. |
| `scenes/WheelSteps.ts` | Turns mouse wheel events into single zoom steps (D-077). |
| `art/animations.ts` | What each activity looks like once the human has arrived: pose frames, icon, facing rule, progress bar (D-080). |
| `scenes/tileAt.ts` | World coordinates to tile position: null outside a map with hard edges, folded back onto a joined map (D-075). |
| `art/pixels.ts` | Re-exports the pixel grids drawn in code, among them humans (a child is the adult picture with two torso rows cut, `child` argument). |
| `art/creatureActions.ts` | Which picture a deer or a wolf shows: walking, the idle loop, the pounce (D-109) or the curled sleep (D-113). |
| `art/humanMoods.ts` | What a human shows besides its activity: flinch, weary, breathing and looking about (D-109). |
| `art/idleLoop.ts` | Where a creature is in its loop of small movements, each id out of step (D-109). |
| `art/pixelGrid.ts`, `humanPixels.ts`, `animalPixels.ts`, `animalLegs.ts`, `deerPixels.ts`, `wolfPixels.ts`, `posePixels.ts`, `terrainPixels.ts`, `shorePixels.ts`, `shelterPixels.ts`, `iconPixels.ts`, `labelPixels.ts` | The pixel grids by subject; `pixels.ts` re-exports them. |
| `art/sprites.ts` | Which tile or frame to show; `changedTreeTiles` finds tree tiles felled since the last call (D-073). |
| `art/terrainTiles.ts` | Which terrain picture each map tile needs, from the tile and its eight neighbours, and the sheet of those pictures. |
| `art/textures.ts` | Builds the terrain sheet, the shelter picture and the sheets of humans and animals. |

## `src/ui`

React panels: `HumanInspector` (split into one module per tab or section; its `WolfAttack` line shows the last wolf bite and whether the human is alarmed; `isAlarmed` in `shared/utils/alarm.ts`), `CreatorPanel` (tools, refusal reason, bush, need and trait editors), `WorldStatus` (the wolf count, shown when wolves are on), `EventLog`, `TimeControls`, `WorldClock` (day, time and real-speed note in the top bar), `ZoomControls`, `HumanCards` (the card row along the bottom and its hide toggle; `cardList.ts` orders the cards using `watchList.ts`, `useHeldOrder.ts` keeps them still while in use), `DockPanel` (the open panel: header with expand and close buttons, bottom sheet under 768px), `useShortScreen.ts` (under 600px of height the cards start hidden), `PanelDock` (labelled buttons that open one panel at a time and keep its scroll position; the Creator panel is one of them, and the tool returns to select whenever another panel or none is open), plus `labels.ts` (names for display) and `time.ts` (tick to clock text). They read snapshots and call store methods; a change to the world goes only through a Creator command.

## `src/app`

| File | Role |
|---|---|
| `main.tsx`, `App.tsx` | Page, panel layout, Phaser start, autosave timer. |
| `worldSession.ts` | Boots the saved or seeded world and holds the app-level state: autosave, export and import. |
| `Game.tsx`, `dockItems.tsx` | The game screen over one store, and the panels of the dock. |
| `store.ts` | `SimulationStore`: owns `WorldState`, clock, event buffer (200), selection, follow, speed, Creator tool mode and `issue`/`check`; React reads it through `useSyncExternalStore`. |
| `storeTypes.ts` | Types the store exposes (`Snapshot`, `HumanView`, `ToolMode`, ...) and zoom limits; `store.ts` re-exports them, and ui imports only from `store.ts`. |
| `storeSnapshot.ts` | Pure `buildSnapshot`: copies the world and the store's own state into a `Snapshot`. |
| `ViewState.ts` | Selected human, camera follow, camera focus request and zoom. |
| `MapTool.ts` | Creator tool on the map: tool mode, newcomer, tile check, picked bush. |
| `SimulationClock.ts` | Real time to ticks; pause, 1× to 32×, burst cap, `alpha` for interpolation. |
| `saveGame.ts` | The one import path for saving (D-050); re-exports `indexedDbStore.ts`, `saveStore.ts` (the store interface), `saveSchema.ts` (schema version and file shape), `restoreWorld.ts`, which uses `saveUpgrades.ts` and `saveValidation.ts`. |
| `tileCodec.ts` | Run-length encoding of `Memory.tiles` in saves and exports, schema 16 (T-043). |
