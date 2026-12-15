# V2 Design: Creator Intervention

Status: **Draft, not approved.** The owner approved the theme as milestone `v2.1` (D-051). This document is the design for review. No code has changed.

Markers: **[verified]** = checked in code at commit `4d29c9f` plus the working tree (only `docs/development/TASKS.md` was modified). **[unverified]** = assumption or estimate, not checked in code or by a run.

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
| R7 | With no commands, behaviour is exactly as before: golden hashes and balance numbers do not move. |
| R8 | The Event Log shows each intervention to the Creator. |
| R9 | Old saves (schema 1, 2 and 3) load and are upgraded. |

### 1.2 Assumptions

| # | Assumption |
|---|---|
| A1 | The command hook exists only as a type. `Command = never` [verified: `engine/types.ts:111`]. `tick` takes `commands` but throws on any [verified: `engine/tick.ts:11-15`]. `SimulationStore.runTicks` calls `tick(this.world)` with no commands [verified: `app/store.ts:111`]. There is no queue in the store. `SPRINT_PLAN.md:137` says "The `Command` queue already exists"; that overstates it. Effort is Medium, not Small. |
| A2 | `tick` increments `world.tick` **before** the commands loop [verified: `engine/tick.ts:13-15`]. This design moves command application before the increment (section 4.2). No command exists today, so nothing changes. |
| A3 | JavaScript runs one task at a time. `runTicks` is synchronous inside one `requestAnimationFrame` callback [verified: `app/store.ts:82-122`]. A click handler therefore can never run in the middle of a tick. Any change made from a handler already lands on a tick boundary. So a command queue is **not** needed for determinism on its own; it is needed for one entry point, validation, the log and replay (section 12 challenges this). |
| A4 | Food bushes sit on grass tiles and do not change the map [verified: `world/structures.ts:172`, `engine/createWorld.ts:66-76`]. Bushes are redrawn every frame [verified: `rendering/scenes/WorldScene.ts:137-145`]. So placing a bush needs no terrain or rendering change. |
| A5 | Terrain and shelters are drawn **once** into a texture [verified: `WorldScene.ts:114-135`]. Lake access tiles are computed once at creation [verified: `createWorld.ts:62`]. Movement follows a stored path without a passability check [verified: `human/movement.ts:4-12`]. So changing terrain, water or shelters at run time needs a redraw, path invalidation and access-tile updates. Out of scope (section 2.2). |
| A6 | Removing a bush the human is gathering crashes the action phase: `world.resources[activity.targetId!]!` then `bush.kind` [verified: `engine/systems/action.ts:92-93`]. Memory never deletes a place that has vanished: `observe` only writes what is seen [verified: `memory/memory.ts:109-116`]. Theme 1 relies on places being permanent (V2_KNOWLEDGE_TRANSFER A1). So bush removal is not safe without a new memory rule. Out of scope (Q3). |
| A7 | Social code already survives a missing partner: it falls back to idle [verified: `social/conversation.ts:56-58`, `77-80`, `142-146`; `engine/systems/decision.ts:41-42`]. A partner who stops conversing ends the conversation as interrupted [verified: `conversation.ts:148-153`]. |
| A8 | Needs status (`critical`, `speedMultiplier`) is recomputed from the need values every tick [verified: `engine/systems/needs.ts:16-28`]. A priority rule interrupts any activity when a need is critical [verified: `ai/decide.ts:35-36`]. |
| A9 | `world.config` is never written by simulation code; only `restoreWorld` replaces it with a merged copy [verified: grep, `app/saveGame.ts:150`]. |
| A10 | The golden test hashes the whole `WorldState` JSON and leaves out only `heard` and `knowledge` [verified: `tests/simulation/golden.test.ts:20-27`]. A new top-level key changes the hash unless it is left out too. |
| A11 | Creator actions are not a V1 exclusion by name, but V1 "only observes" (`V1_SPEC.md:57`, D-004). D-051 approved the theme. Adding or removing humans overlaps theme 3 (population, `v2.2`). |

## 2. Which actions are in the first release

### 2.1 In

| Command | Parameters | Effect | Valid when |
|---|---|---|---|
| `place_food` | `pos`, `amount` (0..`foodCapacity`, default full) | Adds a new `FoodNode` with id `food-<nextId>`, capacity `config.foodCapacity`, `regrowProgress` 0. | Tile is grass, inside the map, reachable from the shelter (`reachableFrom`, `world/validate.ts:8-10`), not inside a shelter (`contains`, `world/structures.ts:9`), and no bush on that tile. |
| `set_food` | `resourceId`, `amount` | Sets a bush's `amount` (0..capacity). Resets `regrowProgress` to 0. | Resource exists and is food. |
| `move_human` | `humanId`, `pos` | Sets `position`; sets `activity` to `idle(tick)`. | Human exists. Tile is grass and reachable from the shelter. |
| `set_need` | `humanId`, `need`, `value` (integer 0..100) | Sets one need. Status follows next tick (A8). | Human exists. |
| `set_trait` | `humanId`, `trait`, `value` (0..1, 2 decimals) | Sets one personality trait. | Human exists; `trait` is a key of `Traits`. |

Why these: each one changes one value in existing data. None changes the map, adds a new kind of entity or removes anything another structure points to. Each has an obvious consequence the Creator can watch: a bush appears, a human goes hungry, a shy human turns social.

Reasons for the validity rules:
- Reachable grass only. A human dropped on an island has no route anywhere; routes exist only over remembered grass (V2_KNOWLEDGE_TRANSFER A3). Generation also guarantees every bush is reachable (ARCHITECTURE 4.2). [unverified] Cost: one flood fill of 65 536 tiles per placement or move; fine for clicks, not for a fuzz test of thousands of commands. A cached `reachable` array can be added if needed.
- `set_food` instead of removing a bush: an emptied bush works with existing code. A human who arrives finds it empty (`found_empty`, `action.ts:26-49`). It regrows normally.
- `move_human` sets idle: the old path is a list of absolute tiles (A5). Keeping it would walk the human back across the map in one step.

### 2.2 Out, with reasons

| Action | Why not now |
|---|---|
| Remove a bush | Crash at `action.ts:92-93` and stale memory forever (A6). Needs a "place vanished" rule in memory and a change to the theme 1 hearsay assumption. Q3. |
| Add a human | It is population growth, theme 3 (`v2.2`). Needs identity, archetype, colour and spawn rules that theme 3 must design. Q2. |
| Remove a human | It is death in effect; V1 has no death (D-008). Social code survives it (A7), but other humans keep memories and hearsay about someone gone. Belongs with births and deaths in theme 3. Q2. |
| Place or remove water | Changes the map: terrain texture is drawn once, stored paths cross the new tile, lake `accessTiles` are fixed, reachability can break (A5). |
| Move, add or remove a shelter | Drawn once into the terrain texture (A5). Overlaps T-030 (build shelter, not approved). |
| Change terrain | Same as water. |
| Change rules (config) at run time | D-004 allows it, but every balance number (D-047, D-049, D-056) depends on config. A save keeps its own config (D-055), so a change would also live forever. Later. |
| Edit memory or affinity | Writes knowledge the human never got by perception. It breaks principle 4 ("knowledge has boundaries") unless designed as its own feature (for example a "vision" or "dream"). Later, as a separate design. |
| Weather, disasters, miracles | New systems. Out. |

## 3. What inhabitants perceive

No inhabitant gets a "Creator" fact. An intervention is either seen as part of the world or felt in the body.

| Command | What a human in view sees | What the affected human feels | Memory written |
|---|---|---|---|
| `place_food` | A bush, on next perception (same tick: commands run before perception). If new to it, `observe` records it as a normal `discovered` food (`memory.ts:113-116`). | | Normal `places` entry and `discovered` experience. Nothing says how it appeared. |
| `set_food` | The new amount, when the bush is in view. | | `lastKnownAmount` updates on sight, as today. |
| `move_human` | Others see the human at the new place when in view and update `lastSeenPos`. | It perceives new surroundings. Its tile memory is kept. If it has never seen the area, it has no route home and must explore. | None about the jump. |
| `set_need` | | The need is simply higher or lower. A low value can trigger a priority rule next decision. | None. |
| `set_trait` | | Decisions weigh the new trait from the next decision on. | None. |

Consequence: a human may "discover" a bush on a tile it remembered as bare grass. It has no way to notice that. That matches principle 9: the world just changed. Whether inhabitants should record unexplained changes (a seed for later beliefs) is Q4. Recommendation: no, not in this release.

The knowledge boundary does not change: `DecisionInput` has no access to commands, the log or events [verified: `ai/decide.ts:13-27`].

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

`set_trait` is typed over `keyof Traits`, so it follows T-031 if the owner approves new traits.

### 4.2 Fixed point: the tick boundary

New module `src/simulation/engine/commands.ts`:

```ts
/** Validates and applies commands in order. Returns events and which were applied. */
export function applyCommands(world: WorldState, commands: readonly Command[], events: SimEvent[]): number
export function validateCommand(world: WorldState, command: Command): CommandError | null
```

Rules:

1. A command applies **between** tick N and tick N+1. It is recorded with `tick: N` (`world.tick` at that moment).
2. `tick(world, commands)` calls `applyCommands` **before** `world.tick += 1`, so commands passed to `tick` follow the same rule (moves `engine/tick.ts:15` above line 13).
3. Commands apply in the order given. `seq` keeps that order in the log. Never sort them.
4. A command that fails validation is not applied and not logged. Validation depends only on world state, so a replay rejects the same commands.
5. No command draws from `world.rng`. New ids come from `world.nextId`, as in `createWorld.ts:42`.
6. Each applied command emits one event (section 7).

### 4.3 Store path

`SimulationStore` gets `issue(command): CommandError | null`:

- It calls `applyCommands(this.world, [command], events)` at once, buffers the events, and publishes.
- This is always a tick boundary (A3). It works the same whether the clock runs or is paused, so the Creator sees the change at once, also while paused. ARCHITECTURE 5 says "the world does not change while paused"; it means time does not advance. A Creator change while paused is intended. Owner to confirm (Q8).
- For `move_human` it also sets `previous` for that human to the new position. Otherwise the scene interpolates from the old position [verified: `store.ts:110`, `168`, `172-174`; `WorldScene.ts:105-112`] and, while paused, draws the human stuck halfway.

UI components call `issue` through a store hook, like `setPaused`. They never import `applyCommands`. The ESLint layer rule already blocks `ui` and `rendering` from simulation mutators (ARCHITECTURE section 2) [verified by MODULES.md text; the rule itself in `tests/architecture/layers.test.ts` not re-read].

### 4.4 Replay

A test helper (not app code) `replay(seed, config, log, ticks)`:

```text
world = createWorld({ seed, sim: config })
for each tick boundary N from 0: apply records with tick N in seq order, then tick(world)
```

Limits:
- Only when `creator.since === 0`. Imported or upgraded saves started their log late.
- Only on the same code version and config. On load `mergeConfig` adds defaults for new keys (`saveGame.ts:163`), and any code change can shift a run. Replay is a test and debug tool, not a save format (section 12, option C).

## 5. Module boundaries

| Layer | Change |
|---|---|
| `simulation/engine` | `Command`, `CreatorRecord`, `CreatorLog` types; `commands.ts` (validate, apply, record); `tick.ts` order; `createWorld` adds `creator: { records: [], nextSeq: 1, since: 0 }`. |
| `simulation` other | `selectors.ts`: `listFood(world)` and `tileInfo(world, pos)` for the tool preview, read-only. No change in `ai`, `memory`, `perception`, `social`. |
| `app` | `store.ts`: `issue`, tool mode state, `previous` fix. `saveGame.ts`: schema 4 and upgrades. `App.tsx`: mount the Creator panel. |
| `rendering` | `WorldScene.ts`: in a tool mode a click reports a tile through `WorldView` (new method `pickTile(x, y)`) instead of selecting a human. Draws a tile highlight under the pointer. Reads only. |
| `ui` | New `CreatorPanel.tsx`; `EventLog.tsx` and `labels.ts` texts. |

`applyCommands` is the only place that changes the world from outside. Future Creator powers add command types here.

## 6. Save schema, upgrade and size

### 6.1 Schema

`WorldState` gains `creator`, so `SAVE_SCHEMA` goes from 3 to 4 (D-050 rule, `saveGame.ts:11-16`). Schema 3 is already taken by D-057 (stale `social.knowledge` config in old saves). Following D-053, old saves are upgraded, not dropped:

| From | Upgrade |
|---|---|
| 1 | Existing `upgradeFromSchema1` (`saveGame.ts:176`), then the steps for 2 and 3, then the 3 to 4 step. |
| 2, 3 | Existing steps (the D-057 knowledge refresh for schema below 3 stays), then the 3 to 4 step. |
| 3 to 4 step | `world.creator ??= { records: [], nextSeq: 1, since: world.tick }`. |

`restoreWorld` already accepts a range, `OLDEST_UPGRADABLE_SCHEMA` (1) to `SAVE_SCHEMA` (`saveGame.ts:129`), and chains the schema 1 and knowledge-refresh upgrades (`saveGame.ts:131`, `151`). This design adds one more `if (file.schema < 4)` step before `runsCleanly`, which stays as the last guard (`saveGame.ts:152`). `WorldState.version` stays 1; IndexedDB `DB_VERSION` stays 1 (`saveGame.ts:198`).

### 6.2 Size

| Item | Estimate [unverified] |
|---|---|
| One record as JSON | about 80 to 110 chars, for example `{"seq":12,"tick":10234,"command":{"type":"set_need","humanId":"human-3","need":"thirst","value":80}}` |
| 1 000 commands | about 100 KB |
| 10 000 commands | about 1 MB |
| A placed bush in `resources` | about 120 chars each |
| Compare | 3-human save about 1.8 MB (theme 1 estimate); 30-human save about 11 MB (D-055) |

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

The `describe` switch in `EventLog.tsx` has no default, so typecheck forces these texts [verified: `ui/EventLog.tsx:12-48`]. `from` is kept so the log can show what changed and a later "undo" could be built from it.

## 8. Determinism

| Hazard | Handling |
|---|---|
| When a command applies | Only at a tick boundary, recorded with `tick` and `seq` (section 4.2). |
| RNG | Commands draw nothing. All values are in the command. |
| New ids | `world.nextId`, saved with the world. |
| Order | Applied in issue order; `seq` stores it. Systems still iterate sorted ids. |
| Floats | `set_need` is an integer; `set_trait` is rounded to 2 decimals in the UI and validated in the simulation. |
| Validation | Pure function of world state; a replay accepts and rejects the same commands. |
| No commands | `applyCommands` with an empty list does nothing. Golden hashes hold once `creator` is left out of the hash (A10). |
| Moved human mid-conversation | The partner ends it as interrupted on its next action (A7). Same in live run and replay. |

## 9. UI

### 9.1 Where controls live

| Piece | Place | Reason |
|---|---|---|
| Creator panel (`ผู้สร้าง`) | New `Panel` in the right column, after the Human Inspector. Closed by default. | Keeps the Inspector a read-only view of the inhabitant. Closing the panel gives the V1 "observe only" page. |
| Tools | Buttons in the panel: Select (default), Place food, Move human. | |
| Map picking | Phaser. In a tool mode a click (not a drag, `DragTracker`) reports the tile to the store. Place food applies at once. Move human: select a human, choose Move, click the tile. Esc or Select ends the tool. | The map is where positions are. The current click already tells a drag from a click [verified: `WorldScene.ts:56-58`]. |
| Need and trait editors | In the panel, for the selected human: one number field or slider per need and trait, with an Apply button. | One command per Apply, not one per slider step, so the log stays small. |
| Bush editor | Click a bush in Select mode with the panel open: shows amount and a field to set it. | |
| Feedback | Invalid target: the highlight turns red and the reason shows in the panel (from `validateCommand`). | |

### 9.2 Undo

No undo in this release. Reasons: inhabitants may already have seen or used the change; a true undo means rewinding the world (snapshot per command, large) or replaying from tick 0 (slow, and only for complete logs). Each action can be reversed by hand with another command (set the need back, set the bush to 0, move the human back). Every event keeps `from` values, so an "inverse command" button can be added later without a data change. Q5.

## 10. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Golden hashes | New `creator` key changes the hash. | Leave `creator` out in `golden.test.ts`, like `heard` and `knowledge`. Hashes must not change. |
| Balance | None without commands. With commands the Creator can make anything happen; that is intended. | Balance harness (`tests/balance/metrics.ts`) runs without commands; T-028 numbers must match exactly. |
| Save size | Log grows without bound. | Estimate 100 KB per 1 000 commands; no cap unless Q6. |
| Crash from bad commands | Dangling ids, impassable tiles. | Validation in the simulation, not only in the UI; command fuzz test (section 11). |
| Stuck human after a move | No route home over remembered grass. | Intended consequence; it explores. Destination must be reachable grass. |
| Scope creep | Add/remove humans (theme 3), terrain and water, shelters (T-030), memory edits, config edits. | Section 2.2 lists them as out. Each needs its own approval. |
| Knowledge boundary leak | A future command writes facts into memory. | No command touches `memory` in this release; a test checks `Experience` and `Percepts` have no creator types. |
| Replay drift across versions | A replay on newer code diverges. | Replay is documented as same-version only; saves store state, not just the log. |
| Two humans on one tile after a move | [unverified] whether any code assumes one human per tile. | Fuzz test; allow it unless a test fails. |

## 11. Test plan

| Test file | What it proves |
|---|---|
| `tests/simulation/commands.test.ts` (new) | Each command: valid case changes exactly the target values; each invalid case (wrong tile, unknown id, out of range) is rejected and not logged; no RNG draw (`world.rng` unchanged); new bush id uses `nextId`; events with `from` and `to`; `move_human` sets idle. |
| `tests/simulation/replay.test.ts` (new) | Live run with 20 scripted commands at set ticks equals `replay(seed, config, log)` after 2 000 ticks (identical JSON), 3 seeds. Commands passed to `tick()` equal commands issued between ticks. |
| `tests/simulation/commandFuzz.test.ts` (new) | 20 seeds x 2 000 ticks, one seeded random valid command every 50 ticks: no throw, needs in 0..100, every human on grass, every `targetId` of `gather` exists. |
| `tests/human/creatorPerception.test.ts` (new) | A placed bush in view is discovered next tick as a normal `discovered` food; out of view it is not known; a moved human keeps its tile memory and others update `lastSeenPos` only on sight; a moved human mid-conversation ends it as interrupted for the partner; `set_food 0` on a bush being gathered ends in `found_empty`, no crash. |
| `tests/simulation/golden.test.ts` | Excludes `creator`; hashes unchanged. |
| `tests/app/saveGame.test.ts` (extend) | Schema 1, 2 and 3 saves upgrade to 4 (`since` = load tick); schema 4 round trip keeps the log; broken saves still dropped. |
| `tests/app/store.test.ts` (extend) | `issue` while paused applies, logs and publishes; `previousPosition` follows a move; invalid commands return an error and change nothing. |
| `tests/rendering/` (new pure helper) | Pointer world position to tile, edge tiles, drag does not pick. |
| `tests/balance` | `BALANCE=1` run: numbers identical to T-028 (no commands). |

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
| Load time | Same | Same | Rerun every tick: [unverified] about 1 ms per tick for 3 humans, so 10 s per 10 000 ticks; far more for 30 humans. |
| Code change breaks saves | No | No | Yes: any rule change makes old saves diverge. |
| Code size | Smallest | Medium | Large |
| Future (history, multiple worlds, Worker thread) | Poor | Good: commands can be posted to a Worker unchanged. | Good for history, poor for evolving code. |

Variant B2: hold commands in the store and pass them into the next `tick()`. Same determinism, but while paused nothing shows until the next tick. B applies at once at the boundary, so the Creator sees the effect while paused.

**Recommendation: B.** It is the hook ARCHITECTURE 3.1 already planned, keeps one place for outside influence, gives replay for tests and debugging, and costs little in save size. A's only advantage is less code; it loses the log and blurs the layer rule. C makes saves fragile against every future rule change.

Challenged assumption: "a command queue is needed so interventions stay deterministic" (ARCHITECTURE 3.1). Not true in this app (A3): the browser already serialises clicks and ticks. The real value of B is validation, the log and replay. That is why B applies at once instead of queueing for the next tick.

## 13. Acceptance metrics

| # | Metric | Pass |
|---|---|---|
| C1 | Golden hashes (seeds 1 and 2, 1 500 ticks) | Unchanged |
| C2 | Balance harness, 20 seeds x 10 000 ticks, no commands | Identical to T-028 numbers (D-056) |
| C3 | Live run vs replay, 3 seeds x 2 000 ticks, 20 commands | Identical JSON |
| C4 | Command fuzz, 20 seeds x 2 000 ticks | No throw; invariants hold |
| C5 | Log size for 1 000 mixed commands | <= 150 KB of JSON |
| C6 | Upgrade | Schema 1, 2 and 3 test saves load and run 3 ticks |
| C7 | Knowledge boundary | Existing survival boundary test passes; no creator type in `Experience`, `Percepts`, `DecisionInput` |
| C8 | Manual (owner) | Each tool works paused and running; Event Log text correct |

## 14. Step plan

Each step ends green on typecheck, lint, tests and build.

| Step | Work | Files | Gate |
|---|---|---|---|
| T1 | Command types, `validateCommand`, `applyCommands`, events, `tick` order change; `creator` field in `createWorld`; golden excludes `creator`. No UI. | `engine/types.ts`, `engine/commands.ts` (new), `engine/tick.ts`, `engine/createWorld.ts`, `tests/simulation/commands.test.ts`, `golden.test.ts`, `ui/EventLog.tsx` + `labels.ts` (event texts, forced by typecheck) | YELLOW (new system, data model) |
| T2 | Save schema 4 with upgrades from 1, 2 and 3. | `app/saveGame.ts`, `tests/app/saveGame.test.ts` | YELLOW (save format) |
| T3 | Replay helper, replay test, fuzz test, perception tests. | `tests/simulation/replay.test.ts`, `commandFuzz.test.ts`, `tests/human/creatorPerception.test.ts` | GREEN (tests only) |
| T4 | Store `issue`, tool mode, `previous` fix. | `app/store.ts`, `tests/app/store.test.ts` | YELLOW (store interface) |
| T5 | UI: Creator panel, Phaser tile picking and highlight, editors. | `ui/CreatorPanel.tsx` (new), `app/App.tsx`, `rendering/scenes/WorldScene.ts`, `ui/labels.ts`, selectors | YELLOW (new UI surface) |
| T6 | Balance confirm run (C2), docs: ARCHITECTURE 3.1, 3.4, 10; MODULES; V1_SPEC creator line; TESTING; decision log entry after owner approval; tag `v2.1` after owner. | `docs/...` | GREEN |

The design as a whole is **RED**: it ends "V1 only observes" (D-004, `V1_SPEC.md:57`), changes the save format and touches simulation, app, UI and rendering. It needs explicit approval of this document before T1.

## 15. Open questions for the owner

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
| Q9 | `move_human` only to grass reachable from the shelter? | Yes. Islands would trap the human for good. |
| Q10 | Should `set_trait` also allow changing the archetype label? | No. Archetype is identity; traits are enough. |
