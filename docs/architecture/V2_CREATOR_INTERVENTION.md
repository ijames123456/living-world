# V2 Design: Creator Intervention

Status: **Implemented and accepted (D-079)**. Approved by the owner (D-078), with all recommendations in section 15. The theme is milestone `v2.1` (D-051). Implemented as steps T0 to T6 on the stacked branches `feat/creator-commands` to `feat/creator-docs` (T-041), then merged with `main` at `886a95d` (icon rail D-074, joined map edges D-075, snapshot throttle D-076), where C2 passed, and at `f80bbe8` (camera zoom D-077, no simulation change); see the two update sections below and `docs/development/PROGRESS.md`.

Markers: **[verified]** = checked in code at commit `e6c3bd7` (clean tree). **[unverified]** = assumption or estimate, not checked in code or by a run.

Revision: first written against `4d29c9f`; refreshed against `e6c3bd7`. Since then wood and trees (D-061), building and shelter capacity (D-062), no starting shelter and random spawn (D-063, D-065, D-066), three new traits and archetypes (D-064), food sharing (D-069), deer (D-067), hunting (D-071) and pixel art (D-072) were merged, and `SAVE_SCHEMA` went from 3 to 10. Design changes in this revision, as opposed to line-number updates: the reachability anchor (section 2.1, Q9), the base-region cache, `set_trait` over seven traits, the effects of `move_human` on the new activities, tile occupancy for `place_food`, save schema 12 (now 13, see below), the balance gate (C2), a New Game golden hash, UI validation through the store, and new questions Q11 to Q13. After review: `move_human` closes a running conversation itself, `set_need` refreshes status at once, a null base tile, the final replay boundary, `WorldView`, the `creator` shape check, bush picking and the C2 exit code are now specified.

## Update after D-073 (chop trees)

D-073 (PR 32) was merged after the sections below were verified at `e6c3bd7`. Where they differ, this section wins. Line numbers below were not re-checked.

| Topic | Now |
|---|---|
| Wood trees (A14, Q12) | `TreeNode` resources no longer exist. Wood comes from `tree` terrain tiles, with partial wood in `WorldState.treeWood`. "No bush and no wood tree on the tile" becomes "no bush": a `tree` tile is already refused as not grass. |
| Map writes (A5, A12) | The map is no longer fixed: felling a tree turns its tile into `grass` for good. Felling only adds passable tiles, so no stored path breaks. |
| Base region cache | The action system drops the cached region when a tree is felled (`invalidateBaseRegion`). A stale cache would make a loaded or replayed world reject a command that the live world accepted, or the reverse. |
| `move_human` | Setting idle also ends chopping; the wood taken stays in the inventory. |
| Save schema (section 6, T2) | 11 is taken by D-073 and 12 by joined map edges (D-075). This design uses 13; saves 1 to 12 are upgraded, and the D-075 step (`map.wrap` follows `config.wrap`) stays. |
| Golden and balance (C1, C2) | The New Game golden hash and the balance baseline are taken on the merged `main`, not on `e6c3bd7`. |
| Fuzz test and `gather_wood` (section 11) | `gather_wood` has `targetId` null since D-073, so the fuzz test checks the target of `gather` only. A deviation from the test list below. |

## Update after D-074 to D-077 (icon rail, joined map edges, snapshot throttle, camera zoom)

Merged into the stack after T6. Where they differ, this section wins.

| Topic | Now |
|---|---|
| Save schema (section 6, T2) | 12 is taken by D-075. The Creator log is schema 13; a schema 12 save gets an empty log, and the D-075 step (`map.wrap` follows `config.wrap`) stays. |
| Positions (section 2) | Position commands take map coordinates only: on a joined map `validateCommand` still rejects a position outside 0..width-1 and 0..height-1 as `out_of_map`. The UI folds the tile before it issues a command. |
| Map picking (section 9) | The pointer position comes from the main camera (`getWorldPoint`), since copy cameras draw the joined map. On a joined map the tile is folded onto the map (`tileAt` uses `wrapPos`). |
| Golden (C1) | `main`'s joined New Game hash replaces the stack's New Game hash, with `creator` left out; its values are unchanged. |
| Panel (section 9) | The Creator panel is an item of the icon rail (`WandSparkles`). The tool returns to select whenever the open rail panel is not the Creator panel (owner decision). |
| Zoom (D-077) | The main camera's world point already accounts for the zoom, so picking needs no change; copy cameras the view does not reach are hidden, and the highlight is drawn by the visible ones. |
| Store (T4) | While the clock runs the store publishes at most every 100 ms; `issue`, `setTool`, `checkTile` and `pickTile` publish at once. |

## 1. Requirements and assumptions

### 1.1 Requirements

| # | Requirement |
|---|---|
| R1 | The Creator can change the running world with a small set of actions (section 2). D-004 lists the long-term powers; this release takes a safe subset. |
| R2 | Every change enters the simulation as a `Command`. UI and rendering never mutate `WorldState` (D-013, ARCHITECTURE section 2). |
| R3 | Commands apply at one fixed point: the boundary between two ticks. Same seed + same config + same commands = same world (ARCHITECTURE goal 2). |
| R4 | Every applied command is recorded with its tick and order, saved with the world, so a run from tick 0 can be replayed. |
| R5 | Inhabitants do not learn that a Creator exists (VISION principle 9). An intervention reaches them only through normal perception and their own body. No "Creator" concept in `Memory`, `Experience`, `Percepts` or `DecisionInput`. |
| R6 | A command never leaves the world in a state the systems cannot run: no crash, no human on an impassable tile, no dangling reference. |
| R7 | With no commands, behaviour is exactly as before: golden hashes and balance numbers do not move. This holds for both world types: the default config (starting shelter) and New Game worlds (no starting shelter, sharing, deer). |
| R8 | The Event Log shows each intervention to the Creator. |
| R9 | Old saves (schema 1 to 11) load and are upgraded. |

### 1.2 Assumptions

| # | Assumption |
|---|---|
| A1 | The command hook exists only as a type. `Command = never` [verified: `engine/types.ts:139`]. `tick` takes `commands` but throws on any [verified: `engine/tick.ts:12`, `16`]. `SimulationStore.runTicks` calls `tick(this.world)` with no commands [verified: `app/store.ts:111`]. There is no queue in the store. `SPRINT_PLAN.md:137` says "The `Command` queue already exists" and ARCHITECTURE 3.1 says V1 "defines the type and the queue" [verified: `ARCHITECTURE.md:53`]; both overstate it. Effort is Medium, not Small. |
| A2 | `tick` increments `world.tick` **before** the commands check [verified: `engine/tick.ts:14-16`]. This design moves command application before the increment (section 4.2). No command exists today, so nothing changes. |
| A3 | JavaScript runs one task at a time. `runTicks` is synchronous inside one `requestAnimationFrame` callback [verified: `app/store.ts:82-122`]. A click handler therefore can never run in the middle of a tick. Any change made from a handler already lands on a tick boundary. So a command queue is **not** needed for determinism on its own; it is needed for one entry point, validation, the log and replay (section 12 challenges this). |
| A4 | Food bushes sit on grass tiles and do not change the map [verified: `engine/types.ts:15-23`, `engine/createWorld.ts:124-134`]. The scene makes one image per resource id the first time it sees it and changes only its frame afterwards [verified: `rendering/scenes/WorldScene.ts:204-221`]. So a placed bush needs no terrain or rendering change: a new id gets a new image. |
| A5 | Terrain is one tilemap layer built once [verified: `WorldScene.ts:179-188`]. Shelters are drawn once per id and never moved or removed [verified: `WorldScene.ts:190-202`]. Lake access tiles are computed once at creation [verified: `createWorld.ts:120`]. Movement follows a stored path without a passability check [verified: `human/movement.ts:4-12`]. The map is written only during world generation [verified: grep for writes to `map.tiles`: `world/structures.ts:186`, `190`, `249`, `world/terrain.ts:26`, `world/validate.ts:30`, all called from `createWorld`]. So changing terrain, water or shelters at run time needs a redraw, path invalidation and access-tile updates. Out of scope (section 2.2). |
| A6 | Removing a bush the human is gathering crashes the action phase: `world.resources[activity.targetId!]!` then `bush.kind` [verified: `engine/systems/action.ts:119-120`]; the same holds for a tree in `gather_wood` [verified: `action.ts:137-138`]. Memory never deletes a place that has vanished: `observe` only writes what is seen [verified: `memory/memory.ts:180-187`, `205-226`]. A removed resource's image is never destroyed [verified: `WorldScene.ts:204-221`]. Theme 1 relies on places being permanent (V2_KNOWLEDGE_TRANSFER A1). So bush removal is not safe without a new memory rule. Out of scope (Q3). |
| A7 | Social code already survives a missing partner: it falls back to idle [verified: `social/conversation.ts:65-67`, `85-89`, `151-155`; `engine/systems/decision.ts:41-42`]. A partner who stops conversing ends the conversation as interrupted [verified: `conversation.ts:157-162`, `180-181`]. Food sharing and hunting also give up safely: a missing or unseen receiver or deer ends the activity [verified: `social/sharing.ts:15-19`, `ai/share.ts:31-32`, `world/hunting.ts:15-19`, `ai/hunt.ts:23-24`]. |
| A8 | Needs status (`critical`, `speedMultiplier`) is recomputed from the need values every tick [verified: `engine/systems/needs.ts:16-28`]. A priority rule interrupts any activity when a need is critical [verified: `ai/decide.ts:37-38`]. |
| A9 | `world.config` is never written by simulation code; only `restoreWorld` replaces it with a merged copy and, for saves before schema 3, the knowledge block [verified: grep, `app/saveGame.ts:169-170`]. |
| A10 | The golden test hashes the whole `WorldState` JSON and leaves out only listed keys: `heard` and `knowledge`, the wood and build-failure keys, the three new traits, `sharing` and `animals`, and tree resources [verified: `tests/simulation/golden.test.ts:20`, `36-49`, `56`, `58-60`]. Both golden runs use `DEFAULT_CONFIG`: starting shelter, 3 humans, sharing off, deer off [verified: `golden.test.ts:63-81`; `engine/config.ts:253-254`, `334-335`]. A new top-level key changes the hash unless it is left out too. No golden hash covers a New Game world. |
| A11 | Creator actions are not a V1 exclusion by name, but V1 "only observes" [verified: `V1_SPEC.md:57`] (D-004). D-051 approved the theme. Adding or removing humans overlaps theme 3 (population, `v2.2`). |
| A12 | New Game worlds have no starting shelter [verified: `app/newGameOptions.ts:87-97`]. World generation makes one reachable region from a base tile: the starting shelter's centre, or the map centre (`worldAnchor`) made grass when there is none [verified: `createWorld.ts:32-37`, `world/structures.ts:128-133`, `291-293`]. Every bush and one shore tile of every lake are made reachable from the base; spawns are drawn only from that region [verified: `createWorld.ts:57-69`, `structures.ts:303-330`; ARCHITECTURE 4.2, `ARCHITECTURE.md:124`]. Deer start in it [verified: `createWorld.ts:141`, `146-154`, `world/animals.ts:9-14`]. Because the map never changes after generation (A5), this "base region" is fixed for the life of a world. There is no other shelter to anchor on: without a starting shelter, humans know only their birthplace (`Memory.origin`) until they build or see one [verified: `createWorld.ts:136-137`, `memory/memory.ts:72-76`, `140-144`]. |
| A13 | Deer live in the optional `world.animals` with their own stream `world.animalRng` and ids `deer-N`; both keys are absent when deer are off [verified: `engine/types.ts:164-167`, `world/animals.ts:9-23`]. Deer step on any grass outside shelters, also onto bush and tree tiles [verified: `engine/systems/animals.ts:16-18`]. Humans do not remember deer; hunting reads percepts only (D-071). |
| A14 | Wood trees are `TreeNode` resources on grass with their own id counter `tree-N`, not taken from `nextId` [verified: `engine/types.ts:30-38`, `createWorld.ts:156-196`]. |
| A15 | Building checks the world truth on every work tick: a bush or tree on the site, a structure within one tile, or `maxShelters` reached ends the build with nothing built; the builder records the failure and the site [verified: `action.ts:232-244`, `252-260`]. Shelter capacity counts humans whose activity is `rest` past its first tick with `targetId` naming the shelter [verified: `action.ts:191-198`, `208-225`]. |
| A16 | UI and rendering may import only types and `simulation/selectors`, not other simulation modules; rendering may not import `app/store` [verified: `eslint.config.js:26-30`, `74-87`; `tests/architecture/layers.test.ts:14-36`]. The scene reaches the store only through the `WorldView` interface, which `SimulationStore` implements [verified: `WorldScene.ts:20-30`, `app/App.tsx:210`]. |

## 2. Which actions are in the first release

### 2.1 In

| Command | Parameters | Effect | Valid when |
|---|---|---|---|
| `place_food` | `pos`, `amount` (integer 0..`foodCapacity`, default full) | Adds a new `FoodNode` with id `food-<nextId>`, capacity `config.foodCapacity`, `regrowProgress` 0. | Tile is inside the map, grass, and in the base region (A12). Not inside any shelter, starting or built (`contains`, `world/structures.ts:9-11`). No bush and no wood tree on that tile. Deer and humans on the tile are allowed. |
| `set_food` | `resourceId`, `amount` | Sets a bush's `amount` (integer 0..capacity). Resets `regrowProgress` to 0. | Resource exists and is food (not a tree or water). |
| `move_human` | `humanId`, `pos` | Sets `position`; sets `activity` to `idle(tick)`. Keeps needs, inventory (food and wood), memory and `Memory.origin`. A running conversation is ended first, as interrupted. | Human exists. Tile is inside the map, grass, and in the base region. Shelters, bushes, trees, deer and other humans on the tile are allowed. |
| `set_need` | `humanId`, `need`, `value` (integer 0..100) | Sets one need and refreshes that human's `status` at once. | Human exists; `need` is a `NeedKind`. |
| `set_trait` | `humanId`, `trait`, `value` (0..1, 2 decimals) | Sets one personality trait. | Human exists; `trait` is one of the seven keys of `Traits`: `curiosity`, `sociability`, `diligence`, `caution`, `courage`, `generosity`, `patience` [verified: `engine/types.ts:69-80`]. |

Why these: each one changes one value in existing data. None changes the map, adds a new kind of entity or removes anything another structure points to. Each has an obvious consequence the Creator can watch: a bush appears, a human goes hungry, a shy human turns social, a timid human starts to hunt.

Reasons for the validity rules:
- Base region only. The first draft said "reachable from the shelter". New Game worlds have no starting shelter (A12), and built shelters can be anywhere, so that anchor no longer exists. The replacement is the base region: the grass region reachable from the starting shelter's centre, or from the map centre in a world without one. It is the region that generation guarantees holds every bush, a shore of every lake, every spawn and every deer (A12). A human dropped outside it, for example on an island, has no route to water; routes exist only over remembered grass (V2_KNOWLEDGE_TRANSFER A3). The base tile is found the same way as `treeHome` finds the tree anchor (`createWorld.ts:198-210`), so that private helper should become one shared `worldBase(world)`. `worldBase` keeps the `TilePos | null` return of `treeHome`: it is null in a starting-shelter world with no structures, and `addTrees` keeps relying on that to skip. When the base is null, or its tile is not grass (`floodFill` then reaches nothing [verified: `shared/utils/grid.ts:108`]), the base region is empty and every position command is rejected, which is safe.
- Cost: one flood fill of 65 536 tiles. The map never changes after generation (A5), so the region can be computed once per world and cached outside `WorldState` (for example a `WeakMap` keyed by `world.map`). It is derived from saved data, so it does not affect saves or determinism. [unverified] One flood fill is cheap enough for clicks; the cache matters for the fuzz test.
- Alternatives considered for the anchor: (a) reachable from the moved human's own position: works for `move_human` but not for `place_food`, which has no human; (b) reachable from any known bush or water access tile: the same region as the base in a valid world, but more code; (c) reachable from the nearest shelter: fails in New Game worlds before the first shelter is built.
- `place_food` tile occupancy: a second bush or a tree on the same tile would give two resources one position, which the build-site check, perception and drawing do not expect [unverified for drawing: two images on one tile]. A shelter tile is excluded, as in the first draft: generation and building never put a bush inside a shelter (a build over a bush is refused, `action.ts:240-242`), so no code expects that case. Deer already walk over bushes (A13), so a deer on the tile is no hazard. A bush placed on a site where someone is building makes that build fail on its next work tick, which the action system already handles (A15).
- `set_food` instead of removing a bush: an emptied bush works with existing code. A human who arrives finds it empty (`found_empty`, `action.ts:47-64`, `116-122`). It regrows normally [verified: `engine/systems/resources.ts:12-21`].
- `move_human` sets idle: the old path is a list of absolute tiles (A5). Keeping it would walk the human back across the map in one step. Idle also cleanly ends every activity that names a target or a shelter: a rest inside a shelter frees its place (A15); a build in progress is abandoned and the wood stays in the inventory; a hunt or a food share ends, and the other side gives up (A7).
- `move_human` and conversations: the command ends a running conversation itself, as interrupted, **before** it changes `position`. Leaving it to the action systems is not enough: if both partners are moved at the same boundary, both become idle, `mustCloseConversation` (`decision.ts:39-46`) fires for neither, and the conversation vanishes with no `human.conversed` event, affinity change or `conversed` experience. Ending it before the move also keeps the partner's memory at the old position, so nobody learns the destination without seeing it. `conversation.ts` exports a small function for this around `endConversation`, with the side that has `seeking` as initiator. A pending invitation (`socialize`) needs no extra step: the existing timeout or chase limit ends it.

### 2.2 Out, with reasons

| Action | Why not now |
|---|---|
| Remove a bush | Crash at `action.ts:119-120` and stale memory forever (A6). Needs a "place vanished" rule in memory and a change to the theme 1 hearsay assumption. Q3. |
| Add a human | It is population growth, theme 3 (`v2.2`). Needs identity, archetype (six now, D-064), colour and spawn rules that theme 3 must design. Q2. |
| Remove a human | It is death in effect; V1 has no death (D-008). Social, sharing and hunting code survive it (A7), but other humans keep memories and hearsay about someone gone. Belongs with births and deaths in theme 3. Q2. |
| Place or remove water | Changes the map: the terrain layer is built once, stored paths cross the new tile, lake `accessTiles` are fixed, reachability can break (A5). |
| Move, add or remove a shelter | Drawn once and never removed (A5). Shelters also carry capacity and occupants (A15), and humans now build them (D-062). |
| Change terrain | Same as water. |
| Deer: place, move or remove | Q11. Deer exist only in New Game worlds (A13). |
| Wood trees: place, or set wood | Q12. Tree ids have their own counter (A14), so a placed tree needs a new id rule. |
| Set inventory (food or wood) | Not requested. Each is one value, but it overlaps food sharing and building balance; later, with Q12. |
| Change rules (config) at run time | D-004 allows it, but every balance number (D-047, D-049, D-056, D-063 to D-071) depends on config. A save keeps its own config (D-055), so a change would also live forever. Later. |
| Edit memory or affinity | Writes knowledge the human never got by perception. It breaks principle 4 ("knowledge has boundaries") unless designed as its own feature (for example a "vision" or "dream"). Later, as a separate design. |
| Weather, disasters, miracles | New systems. Out. |

## 3. What inhabitants perceive

No inhabitant gets a "Creator" fact. An intervention is either seen as part of the world or felt in the body.

| Command | What a human in view sees | What the affected human feels | Memory written |
|---|---|---|---|
| `place_food` | A bush, on next perception (same tick: commands run before perception). If new to it, `observe` records it as a normal `discovered` food (`memory.ts:180-187`, `222-224`). | | Normal `places` entry and `discovered` experience. Nothing says how it appeared. |
| `set_food` | The new amount, when the bush is in view. | | `lastKnownAmount` updates on sight, as today. |
| `move_human` | Others see the human at the new place when in view and update `lastSeenPos`. A conversation partner gets the normal `conversed` experience of an interrupted talk. | It perceives new surroundings. Its tile memory is kept. If it has never seen the area, it has no route home and must explore. Without a starting shelter, home stays its birthplace (`Memory.origin`) until it knows a shelter (D-066), so a lonely walk home may lead back across the map. | None about the jump. |
| `set_need` | A low hunger with no food carried shows as `hungry` to others while sharing is on [verified: `perception/perceive.ts:86-88`], so a neighbour may come to share food. | The need is simply higher or lower. A low value can trigger a priority rule next decision; energy below `ai.buildBelowEnergy` can start a wish to build (D-062). | None. |
| `set_trait` | | Decisions weigh the new trait from the next decision on. `courage` changes home range and hunting, `generosity` telling and sharing, `patience` building (D-064, D-069, D-071). The archetype label does not change (Q10). | None. |

Consequence: a human may "discover" a bush on a tile it remembered as bare grass. It has no way to notice that. That matches principle 9: the world just changed. Whether inhabitants should record unexplained changes (a seed for later beliefs) is Q4. Recommendation: no, not in this release.

The knowledge boundary does not change: `DecisionInput` has no access to commands, the log or events [verified: `ai/decide.ts:15-29`].

## 4. How a command enters the simulation

### 4.1 Data

In `src/simulation/engine/types.ts`:

```ts
export type Command =
  | { type: 'place_food'; pos: TilePos; amount: number }
  | { type: 'set_food'; resourceId: string; amount: number }
  | { type: 'move_human'; humanId: string; pos: TilePos }
  | { type: 'set_need'; humanId: string; need: NeedKind; value: number }
  | { type: 'set_trait'; humanId: string; trait: keyof Traits; value: number }

/** One applied command. `tick` = ticks completed when it was applied. */
export interface CreatorRecord {
  seq: number
  tick: number
  command: Command
}

export interface CreatorLog {
  /** Applied commands, oldest first. */
  records: CreatorRecord[]
  /** Next `seq`. */
  nextSeq: number
  /** Tick the log started: 0 for new worlds, the load tick for upgraded saves. Replay needs 0. */
  since: number
}

export interface WorldState {
  // ...existing fields...
  creator: CreatorLog
}
```

`set_trait` is typed over `keyof Traits`, so it already covers the three traits of D-064 and follows any later change to `Traits`.

### 4.2 Fixed point: the tick boundary

New module `src/simulation/engine/commands.ts`:

```ts
/** Validates and applies commands in order. Returns how many were applied. */
export function applyCommands(world: WorldState, commands: readonly Command[], events: SimEvent[]): number
export function validateCommand(world: WorldState, command: Command): CommandError | null
```

Rules:

1. A command applies **between** tick N and tick N+1. It is recorded with `tick: N` (`world.tick` at that moment).
2. `tick(world, commands)` calls `applyCommands` **before** `world.tick += 1`, so commands passed to `tick` follow the same rule (replaces the throw at `engine/tick.ts:16` and moves it above line 14).
3. Commands apply in the order given. `seq` keeps that order in the log. Never sort them.
4. A command that fails validation is not applied and not logged. Validation depends only on world state, so a replay rejects the same commands.
5. No command draws from `world.rng` or `world.animalRng`, with one exception: ending a conversation in `move_human` uses `endConversation`, which draws from `world.rng` for affinity and told facts. The draws are part of world state and happen in command order, so replay stays exact. New ids come from `world.nextId`, as in `createWorld.ts:99-101` and `action.ts:264`.
6. Each applied command emits one `creator.*` event (section 7). Side effects emit their usual events before it: `human.conversed` (and knowledge events) from `move_human`, `human.need_critical` from `set_need`.
7. `set_need` refreshes `status.critical` and `speedMultiplier` through a helper shared with `needsSystem` (`engine/systems/needs.ts`), which also pushes `human.need_critical` for a newly critical need. Without it a paused world would show stale status, and the next tick would be the first to notice.

### 4.3 Store path

`SimulationStore` gets `issue(command): CommandError | null` and `check(command): CommandError | null`:

- `issue` calls `applyCommands(this.world, [command], events)` at once, adds the events to the Event Log buffer, passes them to the event sinks (the dev world log, `store.ts:124-128`, `App.tsx:80`), and publishes.
- `check` calls `validateCommand` only. The UI needs it for the red highlight (section 9.1), because UI code may not import `engine/commands` (A16).
- This is always a tick boundary (A3). It works the same whether the clock runs or is paused, so the Creator sees the change at once, also while paused. ARCHITECTURE 5 says "the world does not change while paused" [verified: `ARCHITECTURE.md:193`]; it means time does not advance. A Creator change while paused is intended. Owner to confirm (Q8).
- For `move_human` it also sets `previous` for that human to the new position. Otherwise the scene interpolates from the old position and, while paused, draws the human stuck halfway; it would also play the walk frames and turn the sprite towards the jump [verified: `store.ts:62`, `110`, `168`, `172-176`; `WorldScene.ts:118-122`, `170-177`].

UI components call `issue` and `check` through the store, like `setPaused`. They never import `applyCommands`. The ESLint layer rule blocks `ui` and `rendering` from simulation mutators (A16).

### 4.4 Replay

A test helper (not app code) `replay(seed, config, log, ticks)`:

```text
world = createWorld({ seed, sim: config })
for N from 0 to ticks - 1: apply records with tick N in seq order, then tick(world)
apply records with tick == ticks      // issued after the last tick
```

Limits:
- Only when `creator.since === 0`. Imported or upgraded saves started their log late.
- Only on the same code version and config. On load `mergeConfig` adds defaults for new keys (`saveGame.ts:169`, `184-197`), and any code change can shift a run. Replay is a test and debug tool, not a save format (section 12, option C).
- `config` is the full config, so a New Game world (`startingShelter: false`, sharing and deer on) replays from its own config; spawns, trees and deer come from their own seeded streams (A12 to A14).

## 5. Module boundaries

| Layer | Change |
|---|---|
| `simulation/engine` | `Command`, `CreatorRecord`, `CreatorLog` types; `commands.ts` (validate, apply, record); `tick.ts` order; status helper in `systems/needs.ts`; `createWorld` adds `creator: { records: [], nextSeq: 1, since: 0 }`. |
| `simulation/world` | Shared `worldBase(world)` (moved out of `treeHome` in `createWorld.ts:198-210`) and a cached `baseRegion(world)` built on `reachableFrom` (`world/validate.ts:8-10`). |
| `simulation` other | `selectors.ts`: `listFood(world)` and `tileInfo(world, pos)` for the tool preview, read-only. `social/conversation.ts` exports the interrupt function for `move_human`, with no change in behaviour without commands. No change in `ai`, `memory`, `perception`. |
| `app` | `store.ts`: `issue`, `check`, tool mode state, `previous` fix, sinks. `saveGame.ts`: schema 13 and upgrade. `App.tsx`: mount the Creator panel. |
| `rendering` | `WorldScene.ts`: in a tool mode a click reports a tile through `WorldView` instead of selecting a human. Draws a tile highlight under the pointer. The scene reaches the store only through `WorldView` (A16), so the interface gains, for example, `toolMode()`, `pickTile(tile)` and `checkTile(tile)` (builds the command for the current tool and returns `check`'s result, for the red highlight). Reads only. Tiles are 16 pixels now (`WorldScene.ts:17`, `rendering/art/pixels.ts:7`, D-072). |
| `ui` | New `CreatorPanel.tsx`; `EventLog.tsx` and `labels.ts` texts. |

`applyCommands` is the only place that changes the world from outside. Future Creator powers add command types here.

## 6. Save schema, upgrade and size

### 6.1 Schema

`WorldState` gains `creator`, so `SAVE_SCHEMA` goes from 12 to 13 (D-050 rule, `saveGame.ts:12-17`). Schemas 4 to 12 are taken by wood, building, no starting shelter, traits, sharing, deer, hunting, choppable trees and joined map edges (D-061 to D-075). The number is the next free one on `main` after D-075; if another change raises the schema first, this design takes the next one. Following D-053, old saves are upgraded, not dropped:

| From | Upgrade |
|---|---|
| 1 to 12 | Existing steps in `restoreWorld`: schema 1 `Memory.heard` (`saveGame.ts:150`), config merge (`169`), knowledge refresh below 3 (`170`), wood below 4 (`171`), traits below 7 (`172`), choppable trees below 11 (D-073), `map.wrap` from `config.wrap` (D-075); schemas 5, 6, 8, 9 and 10 need only config defaults. Then the new step. |
| New step, below 13 | `world.creator ??= { records: [], nextSeq: 1, since: world.tick }`. |

`restoreWorld` already accepts the range `OLDEST_UPGRADABLE_SCHEMA` (1) to `SAVE_SCHEMA` (`saveGame.ts:32`, `148`). This design adds one more `if (file.schema < CREATOR_SCHEMA)` step before `runsCleanly`, which stays as the last guard (`saveGame.ts:173`, `234-244`). Ticks never read `creator`, so neither `valid` nor `runsCleanly` would catch a schema 13 save whose `creator` is missing or malformed, and the next `issue` would throw. After the upgrade steps, `restoreWorld` checks the shape (`records` is an array, `nextSeq` and `since` are numbers) and drops the save like any other broken one. `WorldState.version` stays 1; IndexedDB `DB_VERSION` stays 1 (`saveGame.ts:247`). One-way, as for D-061 to D-071: code from before this change drops a schema 13 save, and autosave then overwrites it.

Variant not chosen: an optional `creator?`, absent until the first command, as `animals?` is absent when deer are off. It would need no golden exclusion, but `since` could not tell a new world (0) from an upgraded save, so replay could not be trusted.

### 6.2 Size

| Item | Estimate [unverified] |
|---|---|
| One record as JSON | about 80 to 110 chars, for example `{"seq":12,"tick":10234,"command":{"type":"set_need","humanId":"human-3","need":"thirst","value":80}}` |
| 1 000 commands | about 100 KB |
| 10 000 commands | about 1 MB |
| A placed bush in `resources` | about 120 chars each |
| Compare | 3-human save about 1.8 M chars at tick 10 000, measured before wood (PROGRESS, T-021); 30-human save about 11 MB (D-055). Neither was re-measured with wood, shelters, traits or deer. |

IndexedDB has no 5 MB `localStorage` limit (D-055), so the log fits. Recommendation: no cap, because a cap breaks replay. If the owner wants a cap (Q6), keep the newest N records and set `since` to the oldest kept tick, which marks the log as not replayable.

## 7. Events

The Event Log is the Creator's view, not an inhabitant's, so it may name the Creator. Inhabitants never read events.

| Type | Actors | Data | Log text (Thai) |
|---|---|---|---|
| `creator.food_placed` | none | `resourceId`, `pos`, `amount` | `ผู้สร้างวางพุ่มอาหารที่ ({x}, {y})` |
| `creator.food_set` | none | `resourceId`, `from`, `to` | `ผู้สร้างเปลี่ยนอาหารในพุ่มจาก {from} เป็น {to}` |
| `creator.human_moved` | human | `from`, `to` | `ผู้สร้างย้าย {A} ไปที่ ({x}, {y})` |
| `creator.need_set` | human | `need`, `from`, `to` | `ผู้สร้างตั้ง{NEED_LABELS[need]}ของ {A} เป็น {to}` |
| `creator.trait_set` | human | `trait`, `from`, `to` | `ผู้สร้างตั้ง{TRAIT_LABELS[trait]}ของ {A} เป็น {to}` |

The `describe` switch in `EventLog.tsx` has no default, so typecheck forces these texts [verified: `ui/EventLog.tsx:12-55`]. `NEED_LABELS` and `TRAIT_LABELS` exist and `TRAIT_LABELS` is typed over `keyof Traits` [verified: `ui/labels.ts:13`, `20`]. `from` is kept so the log can show what changed and a later "undo" could be built from it. The dev world log receives the events through the store's sinks (section 4.3).

## 8. Determinism

| Hazard | Handling |
|---|---|
| When a command applies | Only at a tick boundary, recorded with `tick` and `seq` (section 4.2). |
| RNG | Commands draw nothing, neither `rng` nor `animalRng`. All values are in the command. |
| New ids | `world.nextId`, saved with the world. Tree and deer ids are not touched (A13, A14). |
| Order | Applied in issue order; `seq` stores it. Systems still iterate sorted ids. |
| Floats | `set_need` and amounts are integers; `set_trait` is rounded to 2 decimals in the UI and validated in the simulation. |
| Validation | Pure function of world state and the map; a replay accepts and rejects the same commands. The base-region cache is derived from the map, which never changes (A5). |
| No commands | `applyCommands` with an empty list does nothing. Golden hashes hold once `creator` is left out of the hash (A10). |
| Moved human mid-activity | Conversation: the partner ends it as interrupted. Share or hunt: the other side gives up. Rest: the shelter place frees. Build: abandoned. All by existing code (A7, A15); same in live run and replay. |

## 9. UI

### 9.1 Where controls live

| Piece | Place | Reason |
|---|---|---|
| Creator panel (`ผู้สร้าง`) | New `SideRail` item, after the Human Inspector. Closed by default. | Keeps the Inspector a read-only view of the inhabitant. Closing the panel gives the V1 "observe only" page. |
| Tools | Buttons in the panel: Select (default), Place food, Move human. | |
| Map picking | Phaser. In a tool mode a click (not a drag, `DragTracker`) reports the tile to the store: `Math.floor(worldX / TILE_PIXELS)`, with 16-pixel tiles, from the main camera's world point; on a joined map (D-075) the tile is then folded onto the map (`wrapPos`). Place food applies at once. Move human: select a human, choose Move, click the tile. Esc or Select ends the tool. | The map is where positions are. The current click already tells a drag from a click and then calls `selectNear` [verified: `WorldScene.ts:67-79`, `93-101`]. |
| Need and trait editors | In the panel, for the selected human: one number field or slider per need (4) and trait (7), with an Apply button. | One command per Apply, not one per slider step, so the log stays small. |
| Bush editor | Click a bush in Select mode with the panel open: shows amount and a field to set it. A human wins: the click calls `selectNear` first, and only when it selects nobody is the bush on the clicked tile picked. | Bushes are drawn under deer and humans (`WorldScene.ts:35`), which matches this order. The bush needs its own tile pick, not `selectNear`, so `selectNear` must report whether it selected someone. |
| Feedback | Invalid target: the highlight turns red and the reason shows in the panel (from the store's `check`, section 4.3). | |

### 9.2 Undo

No undo in this release. Reasons: inhabitants may already have seen or used the change; a true undo means rewinding the world (snapshot per command, large) or replaying from tick 0 (slow, and only for complete logs). Each action can be reversed by hand with another command (set the need back, set the bush to 0, move the human back). Every event keeps `from` values, so an "inverse command" button can be added later without a data change. Q5.

## 10. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Golden hashes | New `creator` key changes the hash. | Leave `creator` out in `golden.test.ts`, like the keys in A10. Hashes must not change. |
| New Game paths have no golden hash | A change in the deer, sharing or no-shelter code paths would not show (A10). | Before T1, take a New Game golden hash (for example `toSimConfig(normalizeOptions({ ...PRESETS.normal }))`, as the balance harness does, seeds 1 and 2, 3 000 ticks) on the base commit; it must not change. Q13. |
| Balance | None without commands. With commands the Creator can make anything happen; that is intended. | Balance runs without commands give byte-identical `BALANCE_OUT` JSON on the base commit and the branch (C2). |
| Save size | Log grows without bound. | Estimate 100 KB per 1 000 commands; no cap unless Q6. |
| Crash from bad commands | Dangling ids, impassable tiles. | Validation in the simulation, not only in the UI; command fuzz test (section 11). |
| Stuck human after a move | No route home over remembered grass. | Intended consequence; it explores. Destination must be in the base region. |
| Placed bush on a build site | The builder's build fails and the site is blocked for that human. | Existing failure path (A15); a test covers it. |
| One-way save | Older code drops a schema 13 save. | Same as D-061 to D-071; noted in the decision log entry. |
| Scope creep | Add/remove humans (theme 3), terrain and water, shelters, deer, trees, inventory, memory edits, config edits. | Section 2.2 lists them as out. Each needs its own approval. |
| Knowledge boundary leak | A future command writes facts into memory. | No command writes a Creator fact into `memory` in this release. The only memory a command writes is the normal record of a conversation that `move_human` interrupts (section 2.1). A test checks `Experience` and `Percepts` have no creator types. |
| Replay drift across versions | A replay on newer code diverges. | Replay is documented as same-version only; saves store state, not just the log. |
| Two humans on one tile after a move | [unverified] whether any code assumes one human per tile. Spawns are distinct tiles, but nothing found forbids sharing a tile while walking. | Fuzz test; allow it unless a test fails. |

## 11. Test plan

| Test file | What it proves |
|---|---|
| `tests/simulation/commands.test.ts` (new) | Each command: valid case changes exactly the target values; each invalid case (outside the map, not grass, outside the base region, inside a shelter, bush or tree on the tile, unknown id, tree id for `set_food`, unknown need or trait, out of range, not an integer) is rejected and not logged; no RNG draw (`world.rng` and `world.animalRng` unchanged); new bush id uses `nextId`; events with `from` and `to`; `move_human` sets idle and keeps inventory; a null base rejects position commands; `set_need` updates `status` at once and emits `human.need_critical` once. The no-RNG check excludes `move_human` of a conversing human. Run on a default world and a New Game world. |
| `tests/simulation/replay.test.ts` (new) | Live run with 20 scripted commands at set ticks equals `replay(seed, config, log)` after 2 000 ticks (identical JSON), 3 seeds, default config and New Game config. Commands passed to `tick()` equal commands issued between ticks. |
| `tests/simulation/commandFuzz.test.ts` (new) | 20 seeds x 2 000 ticks, New Game config (sharing, deer, building on) and default config, one seeded random valid command every 50 ticks: no throw; needs in 0..100; traits in 0..1; every human on grass in the base region; every `gather` and `gather_wood` `targetId` exists in `world.resources` and in that human's `memory.places`; structures at most `maxShelters`. |
| `tests/human/creatorPerception.test.ts` (new) | A placed bush in view is discovered next tick as a normal `discovered` food; out of view it is not known; a moved human keeps its tile memory and `origin`, and others update `lastSeenPos` only on sight; a moved human mid-conversation ends it as interrupted for the partner, who remembers the old position; moving both partners at one boundary still records one `human.conversed`; moving the invited partner while a `socialize` invitation is pending ends without a crash or a stuck initiator; moving a resting human frees its shelter place; moving a builder ends the build with the wood kept; moving a hunter or a food giver ends the activity, no crash; a bush placed on a build site makes that build fail; `set_food 0` on a bush being gathered ends in `found_empty`, no crash. |
| `tests/simulation/golden.test.ts` | Excludes `creator`; the five existing hashes unchanged; new New Game hash (Q13) unchanged. |
| `tests/app/saveGame.test.ts` (extend) | Schema 1, 3, 6, 10, 11 and 12 saves upgrade to 13 (`since` = load tick); schema 13 round trip keeps the log; a schema 13 save with a missing or malformed `creator` is dropped; broken saves still dropped. |
| `tests/app/store.test.ts` (extend) | `issue` while paused applies, logs, feeds the sinks and publishes; `previousPosition` follows a move; invalid commands return an error and change nothing; `check` changes nothing. |
| `tests/rendering/` (new pure helper) | Pointer world position to tile with 16-pixel tiles, edge tiles, drag does not pick. |
| `tests/balance` | `npm run balance` without commands, four runs (default, `BALANCE_OFF=1`, `BALANCE_PRESET=normal`, `BALANCE_PRESET=hard`): `BALANCE_OUT` JSON identical to the base commit (C2). Judged by the JSON only, see C2. |

Commands per step: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## 12. Alternatives

| | A: Immediate mutation | B: Command at tick boundary, logged (recommended) | C: Log as the save (event sourcing) |
|---|---|---|---|
| How | App helpers change `WorldState` directly from click handlers. | `Command` union; `applyCommands` validates, applies and records; store and `tick()` both use it. | Save only seed, config and the command log; rebuild by replay on load. |
| Deterministic | Yes in practice (A3), but nothing records it, so a run cannot be reproduced. | Yes, and reproducible. | Yes. |
| Single entry point, validation | No; logic spreads into `app`. | Yes. | Yes. |
| Layer rule (D-013) | `ui` must call `app` mutators that touch the world; weakens the rule. | Clean. | Clean. |
| Replay | No. | Yes, from tick 0, same version. | Required for every load. |
| Save size | +0 | +about 100 KB per 1 000 commands | Very small (KBs). |
| Load time | Same | Same | Rerun every tick: [unverified] about 1.2 ms per tick for 3 humans and 13 ms for 50 (PROGRESS, `d8c7f54`, before wood, building and deer), so about 12 s per 10 000 ticks with 3 humans and far more with 30. |
| Code change breaks saves | No | No | Yes: any rule change makes old saves diverge. |
| Code size | Smallest | Medium | Large |
| Future (history, multiple worlds, Worker thread) | Poor | Good: commands can be posted to a Worker unchanged. | Good for history, poor for evolving code. |

Variant B2: hold commands in the store and pass them into the next `tick()`. Same determinism, but while paused nothing shows until the next tick. B applies at once at the boundary, so the Creator sees the effect while paused.

**Recommendation: B.** It is the hook ARCHITECTURE 3.1 already planned, keeps one place for outside influence, gives replay for tests and debugging, and costs little in save size. A's only advantage is less code; it loses the log and blurs the layer rule. C makes saves fragile against every future rule change.

Challenged assumption: "a command queue is needed so interventions stay deterministic" (ARCHITECTURE 3.1). Not true in this app (A3): the browser already serialises clicks and ticks. The real value of B is validation, the log and replay. That is why B applies at once instead of queueing for the next tick.

## 13. Acceptance metrics

| # | Metric | Pass |
|---|---|---|
| C1 | Golden hashes: the five existing ones (seeds 1 and 2 at 1 500 ticks; seeds 1, 2 and 7 at 3 000 ticks) and the New Game hash of Q13 | Unchanged |
| C2 | Balance harness, 20 seeds x 10 000 ticks, no commands: default, `BALANCE_OFF=1`, `BALANCE_PRESET=normal`, `BALANCE_PRESET=hard` | `BALANCE_OUT` JSON identical to the base commit. For reference, the last recorded numbers: default worst hunger or thirst critical 0.21%, 451 conversations (off 0.81%, 443) (D-056, D-062); New Game `normal` 1 seed at 0, worst 5.4%, 880 conversations, 608 deer taken; `hard` 7 seeds at 0 (PROGRESS, T-031d; not re-run for this document). The T-028 numbers alone no longer cover the code. `normal` and `hard` exit red on the base commit too, because `knowledge.balance.ts` asserts that no seed reaches 0; `BALANCE_OUT` is written before that assertion. This red exit is expected, and these runs are not part of the "ends green" rule of section 14. |
| C3 | Live run vs replay, 3 seeds x 2 000 ticks, 20 commands, default and New Game config | Identical JSON |
| C4 | Command fuzz, 20 seeds x 2 000 ticks, default and New Game config | No throw; invariants hold |
| C5 | Log size for 1 000 mixed commands | <= 150 KB of JSON |
| C6 | Upgrade | Schema 1, 3, 6, 10 and 11 test saves load and run 3 ticks |
| C7 | Knowledge boundary | Existing survival boundary test passes; no creator type in `Experience`, `Percepts`, `DecisionInput` |
| C8 | Manual (owner) | Each tool works paused and running, in a New Game world and a `?seed=` world; Event Log text correct |

## 14. Step plan

Each step ends green on typecheck, lint, tests and build.

| Step | Work | Files | Gate |
|---|---|---|---|
| T0 | New Game golden hash on the base commit (Q13). Record the four `BALANCE_OUT` files of the base commit for C2. | `tests/simulation/golden.test.ts` | GREEN (test only) |
| T1 | Command types, `worldBase` and cached base region, `validateCommand`, `applyCommands`, events, `tick` order change; `creator` field in `createWorld`; golden excludes `creator`. No UI. | `engine/types.ts`, `engine/commands.ts` (new), `engine/tick.ts`, `engine/createWorld.ts`, `world/validate.ts` or a new `world/base.ts`, `tests/simulation/commands.test.ts`, `golden.test.ts`, `ui/EventLog.tsx` + `labels.ts` (event texts, forced by typecheck) | YELLOW (new system, data model) |
| T2 | Save schema 13 with the upgrade from 1 to 12. | `app/saveGame.ts`, `tests/app/saveGame.test.ts` | YELLOW (save format) |
| T3 | Replay helper, replay test, fuzz test, perception tests. | `tests/simulation/replay.test.ts`, `commandFuzz.test.ts`, `tests/human/creatorPerception.test.ts` | GREEN (tests only) |
| T4 | Store `issue`, `check`, tool mode, `previous` fix, sinks. | `app/store.ts`, `tests/app/store.test.ts` | YELLOW (store interface) |
| T5 | UI: Creator panel, Phaser tile picking and highlight, editors. | `ui/CreatorPanel.tsx` (new), `app/App.tsx`, `rendering/scenes/WorldScene.ts` (`WorldView`), `ui/labels.ts`, selectors | YELLOW (new UI surface) |
| T6 | Balance confirm runs (C2), docs: ARCHITECTURE 3.1, 3.4, 10; MODULES; V1_SPEC creator line; TESTING; decision log entry after owner approval; tag `v2.1` after owner. | `docs/...` | GREEN |

The design as a whole is **RED**: it ends "V1 only observes" (D-004, `V1_SPEC.md:57`), changes the save format and touches simulation, app, UI and rendering. It needs explicit approval of this document before T0.

## 15. Questions for the owner (answered: all recommendations accepted, D-078)

| # | Question | Recommendation |
|---|---|---|
| Q1 | Approve the first-release set: place food, set food amount, move human, set need, set trait? | Yes. |
| Q2 | Add and remove humans: now, or with theme 3 (population, `v2.2`)? | With theme 3. They are births and deaths in effect. |
| Q3 | Remove a bush: now, with a new memory rule "a remembered place in view that is not there is forgotten"? It also changes the theme 1 assumption that places are permanent. | Not now. Use `set_food 0`. |
| Q4 | Should an inhabitant record unexplained changes (for example "I woke up somewhere else") as an experience? | No in this release. A good seed for later beliefs and myths; design it separately. |
| Q5 | Undo? | No. Reverse by another command; `from` values in events allow an inverse button later. |
| Q6 | Cap the command log? | No cap. About 100 KB per 1 000 commands. |
| Q7 | Creator panel open by default, or closed (observe-first)? | Closed by default. |
| Q8 | May changes apply while paused (seen at once), although time does not advance? | Yes. |
| Q9 | `place_food` and `move_human` only on grass in the base region: the region generation makes reachable from the starting shelter, or from the map centre when there is none? (Replaces "reachable from the shelter", which New Game worlds no longer have.) | Yes. It is the one region that holds all water, food, spawns and deer; elsewhere a human could be trapped for good. |
| Q10 | Should `set_trait` also allow changing the archetype label (six archetypes now)? | No. Archetype is identity; traits are enough. |
| Q11 | Deer commands (place, move or remove a deer) in this release? | No. Deer exist only in New Game worlds and are replaced at once when hunted, so the Creator gains little. Removal would be safe in code (A7, A13) and is the easiest later addition. |
| Q12 | Wood-tree commands (place a tree, set wood) or inventory edits in this release? | No. Tree ids need a new id rule (A14), and wood matters only for building. A `set_wood` on an existing tree is cheap and could join `set_food` later. |
| Q13 | Add a golden hash for a New Game world (no starting shelter, sharing, deer) before T1, so R7 is proven for that world type too? | Yes. Today no golden hash covers those code paths (A10). |
