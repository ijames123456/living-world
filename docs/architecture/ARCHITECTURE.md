# Architecture

Status: **Approved** by the owner on 2026-12-15 (T-002). Decisions are recorded as D-013 to D-019 in `DECISION_LOG.md`.

## 1. Goals

1. Simulation is pure TypeScript: no Phaser, React, DOM, timers or `Math.random`.
2. Same seed + same config + same commands = same world, tick for tick.
3. Inhabitants decide only from what they perceive and remember, never from world truth.
4. All world state is plain, serializable data.
5. V1 stays small. Extension points exist only where they cost almost nothing now.

## 2. Layers

```text
┌──────────────────────────── app ────────────────────────────┐
│  SimulationClock (real time → ticks)   SimulationStore       │
└───────┬──────────────────────────┬───────────────────┬──────┘
        │ tick()                    │ snapshot           │ snapshot
┌───────▼────────┐        ┌────────▼───────┐   ┌───────▼───────┐
│  simulation    │        │  ui (React)    │   │ rendering     │
│  (pure TS)     │        │  panels        │   │ (Phaser)      │
└───────┬────────┘        └────────────────┘   └───────────────┘
        │
┌───────▼────────┐
│  shared        │  types, seeded RNG, math, grid utils
└────────────────┘
```

Import rules (enforced by ESLint `no-restricted-imports`):

| Layer | May import |
|---|---|
| `shared` | nothing project-internal |
| `simulation` | `shared` |
| `rendering` | `shared`, simulation **types and read-only selectors** |
| `ui` | `shared`, simulation types and selectors, `app` store hooks |
| `app` | everything; it wires the layers together |

Rendering and UI never call simulation mutators. Clicking a human in Phaser sets `selectedHumanId` in the app store; it does not touch the world.

## 3. Simulation core

### 3.1 Public API

```ts
createWorld(config: WorldConfig): WorldState
tick(state: WorldState, commands?: Command[]): TickResult   // mutates state in place
validateCommand(state, command): CommandError | null        // why it would be rejected now
applyCommands(state, commands, events): number              // apply and log between ticks
// TickResult = { events: SimEvent[] }
```

- `tick` mutates in place for speed and simplicity. Snapshots for tests or debugging use `structuredClone`.
- `Command` is the single entry point for outside influence (V2.1, D-078): `place_food`, `set_food`, `move_human`, `set_need`, `set_trait`. Commands apply at the boundary between two ticks, before `world.tick` increments; `tick` passes its `commands` to `applyCommands`. A rejected command changes nothing and is not logged. There is no queue: the store applies a command at once, also while paused.
- Each applied command is recorded in `world.creator` with its `seq` and tick and is saved with the world, so the same seed, config and commands replay to the same world. Position commands are accepted only in the base region (`world/base.ts`). Inhabitants get no Creator fact: they notice a change only through perception and their own body.
- Pause and speed are not commands. They belong to the clock (section 5).

### 3.2 WorldState

```ts
interface WorldState {
  version: 1
  seed: number
  rng: RngState                 // PRNG state lives in the world, so it serializes
  tick: number                  // 1 tick = 1 simulated minute
  config: SimConfig             // balancing numbers: rates, thresholds, radii
  map: TileMap                  // 256×256 (D-039), flat arrays indexed y * width + x
  resources: Record<ResourceId, ResourceNode>
  structures: Record<StructureId, Structure>
  spawnPoints: TilePos[]        // chosen at generation
  animals?: Record<string, Animal>  // deer, absent when off (D-067)
  treeWood?: Record<string, number> // wood left in chopped, standing tree tiles by tile index; absent until the first chop (D-073)
  animalRng?: RngState          // their own stream
  population?: Population       // life records and population stream; only in a New Game world with `config.population` (v2.2, D-081)
  wolves?: Record<string, Wolf> // only with `config.wolves`; `wolfRng` is their own stream (v2.2)
  wolfRng?: RngState
  humans: Record<HumanId, Human>
  nextId: number                // id generator, also used for placed bushes
  creator: CreatorLog           // applied commands, `nextSeq`, `since` (D-078)
}
```

- Records keyed by string id, never array positions, so entities can be added or removed later (population growth, Creator removal).
- Iteration always uses sorted ids. Never rely on object key order.
- No globals and no singletons: several `WorldState`s can exist side by side (future multiple worlds).

### 3.3 Human

```ts
interface Human {
  id: HumanId
  identity: { name: string; archetype: Archetype; appearance: Appearance }
  personality: Traits                 // archetype base + seeded secondary traits, 0..1 each
  needs: { hunger: number; thirst: number; energy: number; social: number }  // 0..100, 100 = satisfied
  position: TilePos
  inventory: { food: number; wood: number }  // each capped by config; wood is chopped from tree tiles (D-073) and spent on building (D-062)
  memory: Memory
  activity: Activity                  // current multi-tick action
  status: { critical: NeedKind[]; speedMultiplier: number }
  life?: Life                         // sex, birth tick, lifespan, HP, generation, parents; only in a population world (v2.2)
}
```

### 3.4 Tick pipeline

Systems are plain functions `(state, ctx) => void` that run in a fixed order. `ctx` carries the RNG and the event sink for that tick.

| # | System | Work |
|---|---|---|
| 1 | commands | apply the commands passed in, before the tick counter increments (`engine/commands.ts`) |
| 2 | needs | decay needs; set critical status (D-008) |
| 2a | life | population worlds only: old age, HP drain and regeneration, death and removal of the dead (`human/life.ts`, section 4.9) |
| 3 | perception | compute what each human sees within vision radius |
| 4 | memory | write observations into memory; age old entries |
| 4a | community | only with `config.communities`: each human reviews its own group once a day (`engine/systems/community.ts`, D-104) |
| 5 | decision | humans with no activity, or interrupted by a priority rule, choose a new activity |
| 6 | action | advance each activity one step: move, gather, chop wood from a tree tile beside the human (a felled tree becomes grass, D-073), eat, drink, rest (shelter capacity, D-062), converse, build (D-062), share food (D-069) |
| 6a | birth | population worlds only: a woman and a man who meet B1 to B7 of D-081 have a child (`human/birth.ts`) |
| 7 | resources | regrow food (D-010); felled trees do not regrow (D-073) |
| 7a | animals, wolves | deer move; wolves move and bite (`engine/systems/animals.ts`, `wolves.ts`); wolves only with `config.wolves` |
| 8 | events | flush events for the log |

Humans are processed in sorted id order. Conflicts (two humans gathering the last food) resolve in that order. Seeded shuffling can replace it later if the bias shows.

## 4. Subsystems

### 4.1 Randomness (`shared/rng`)

A small own PRNG (sfc32 or mulberry32) with explicit state; no dependency. Each use draws from `ctx.rng`. Generation derives sub-seeds by label (`deriveSeed(seed, 'terrain')`) so a change in one generator does not reshuffle the others.

### 4.2 World generation (`simulation/world`)

1. **Terrain:** seeded value noise (own code, about 40 lines) gives grass, dense forest and rock tiles. On a joined map (`config.wrap`, D-075) the noise repeats every map width (`periodicNoise`, a whole number of lattice cells), so forest and rock run on across the seam; lakes, groves and the spawn cluster may cross it, shelters may not. With `config.solidShelters` (D-080, on in New Game) a shelter's tiles are `structure` on the map: impassable, entered from the tile outside the south door.
2. **Major structures:** hand-defined templates placed at fixed or seeded anchors: a lake or stream (water), a shelter, food groves.
3. **Details:** scatter food bushes and decoration within rules.
4. **Validation:** flood fill from the shelter, or from the map centre when the world has no starting shelter (`config.startingShelter` false, D-063). Every water source, food node, shelter and spawn point must be reachable. Without a starting shelter, humans spawn on distinct random tiles of that reachable region, from their own random stream. On failure, carve a path. Generation never returns an invalid world; a test runs many seeds to check it.

### 4.3 Perception and knowledge boundary (`simulation/perception`)

- V1 vision: a radius around the human (from config). Line of sight is deferred.
- Perception produces a `Percept` list: visible tiles, resources, humans.
- **The boundary rule:** decision code receives `DecisionInput = { self, percepts, memory, config }`. It does not receive `WorldState`. This makes "inhabitants do not know everything" a type-level guarantee, not a convention.

### 4.4 Memory (`simulation/memory`)

| Kind | Content | Used by |
|---|---|---|
| Location | `tile → { kind, lastSeenTick, lastKnownAmount }` for water, food, shelter | choosing where to eat, drink, rest |
| Social | `humanId → { affinity -100..100, familiarity, lastInteractionTick, lastSeenPos }` | choosing whom to approach |
| Personal | capped list of recent experiences (`ate`, `found water`, `conversation went well`, `heard`, `heard_confirmed`, `heard_wrong`) | small preference bias |
| Hearsay | `Memory.heard`: facts told by another human, with source, tick and confidence; fades, is confirmed or refuted on sight | lures Explore only; never a route (V2, `V2_KNOWLEDGE_TRANSFER.md`) |
| Group | `Memory.group` (optional, only with `config.communities`): the id, home and members this human believes in (D-104) | choosing to found, join, split or leave a group (`ai/groupChoice.ts`); no other decision reads it yet |

Memory can be wrong: a remembered bush may be empty when the human arrives. That outcome updates memory and is intended.

Each memory entry is a discrete fact. That shape is what lets humans tell each other facts in conversation (V2) without redesign.

### 4.5 Decision (`simulation/ai`)

1. **Priority rules** (critical needs) run first, for example: thirst critical and water known → drink; thirst critical and no water known → explore and look for water. Energy critical → rest at the nearest known shelter or on the spot.
2. **Utility AI** otherwise. For each candidate action:

   `score = needUrgency × personalityWeight × feasibility − distanceCost + smallSeededNoise`

   Feasibility comes from memory and percepts (no known food means Gather Food scores low and Explore scores higher). Personality shifts weights: Explorer values exploration, Settler values staying near shelter and stocking food, Social values approaching others.
3. **Commitment:** a chosen activity runs until done, failed, or interrupted by a priority rule. This stops humans flipping between actions every tick.

Actions: Explore, Gather Food, Eat, Drink Water, Rest, Socialize (D-007).

### 4.6 Movement

Breadth-first search on the 8-direction tile grid without corner cutting (D-042), over remembered passable tiles. When the map's edges join (D-075) every step, neighbour, distance and view goes on across the seam; all of it goes through `shared/utils/grid.ts` with the map's `GridSize` (`wrap` included), never raw coordinate differences. Humans path only to targets they know. Explore picks the nearest unknown frontier, with a personality bias. Critical needs lower `speedMultiplier` (D-008): a human moves one tile every N ticks.

### 4.7 Social (`simulation/social`)

1. A initiates Socialize toward B, chosen from memory and percepts, and walks next to B.
2. B accepts or declines on its own next decision, via its own utility. A human cannot be forced into conversation.
3. A conversation lasts several ticks. Both humans gain social need. Affinity changes by trait compatibility plus seeded noise. An event is emitted.
4. When a conversation completes, each side tells the other one fact (`social/knowledge.ts`). The listener stores it as hearsay, not first-hand memory. With `config.communities`, the two may then found, join or split a group (`social/groups.ts`).

Activity kinds: `socialize` (walking to the partner or waiting for an answer) and `converse` (the conversation is running). For both, `targetId` is the partner's human id. Each human keeps `affinity` (-100..100, changed only by conversation), `familiarity` (0..100) and `lastInteractionTick` per known human in `Memory.humans`. Tuning lives in `config.social`.

### 4.8 Events (built in `engine/tick.ts` and the systems)

`SimEvent = { tick, type, actors, data }`, for example `human.ate`, `human.met`, `resource.depleted`. The event log UI reads them. Later, the same stream can feed historical records.

Social event types. `actors[0]` does the verb, `actors[1]` is the other human.

| Type | Actors | Data |
|---|---|---|
| `human.met` | self, other | none |
| `human.invited` | initiator, partner | none |
| `human.declined` | decliner, initiator | none |
| `human.conversation_started` | initiator, partner | none |
| `human.shared_knowledge` | speaker, listener | `what` (water, food or shelter); only new facts |
| `human.confirmed_knowledge` | listener, original speaker | `what`; the listener saw the told fact |
| `human.conversed` | initiator, partner | `ticks`, `completed` (false when a priority rule interrupted it), `affinityChange` in actor order |
| `human.shared_food` | giver, receiver | none; one food changed hands (D-069) |
| `human.hunted` | hunter | `animalId`; a deer became food (D-071) |

Creator events (V2.1) have no actors, except `creator.human_moved`, `creator.need_set` and `creator.trait_set`, where `actors[0]` is the human: `creator.food_placed`, `creator.food_set`, `creator.human_moved`, `creator.need_set`, `creator.trait_set`.

The store keeps the newest `EVENT_LOG_CAPACITY` (200) events, each with a sequence `id`.

### 4.9 Population, death and wolves (v2.2, D-081, D-087)

Present only in a New Game world with `config.population`. The default config and saves from before v2.2 contain none of it, so their golden hashes do not move.

- **Life.** `Human.life` holds sex, `bornTick`, `lifespan`, HP and parents. `WorldState.population` holds the compact `LifeRecord` of everyone ever created, the dead included, and the population's own random stream, so the main `rng` is never drawn from.
- **Death.** `lifeSystem` runs after `needsSystem`. A human dies of old age at `lifespan`, or when HP reaches 0 after hunger, thirst or a wolf bite. `removeHuman` takes the human out of `humans` and clears references (design section 6). The Creator `remove_human` uses the same path. If nobody is left the world keeps ticking and shows the extinct banner.
- **Birth.** `birthSystem` runs after the actions. The child is placed beside the mother, inherits traits, and knows nothing. The population cap is 30 (D-087).
- **Wolves.** `wolfSystem` moves wolves every `moveEveryTicks` ticks and bites a human resting outdoors. Wolves have their own stream (`wolfRng`) and ids, and cannot enter shelters. An attacked human is alarmed and plans a shelter. Wolves do not see or flee humans.
- **Rest.** With `config.animals.rest` or `config.wolves.rest`, an animal stays put for the first `restTicks` of every `periodTicks`, shifted per id (`world/rest.ts`, D-113). A hungry wolf with prey within `senseRadius` hunts anyway.
- **Independence.** All of it lives in `simulation/`. Rendering only draws `listWolves`; UI shows counts and the life record. Neither decides anything.

## 5. Time (`app/SimulationClock`)

- A fixed-step accumulator driven by `requestAnimationFrame`. At 1×, one tick per second. 2× to 32× run two to 32 ticks per real second; simulated time per tick does not change.
- Pause stops the accumulator. The world does not change while paused.
- Each frame the clock exposes `alpha` (0..1 progress to the next tick). Rendering interpolates a human's previous and current position with it, giving smooth movement from discrete ticks.
- A step limit per frame avoids a spiral when the tab was in the background.

## 6. Rendering (`rendering/`)

- One Phaser scene: a tilemap built once from `map`, sprites per human and resource.
- Each frame it reads the latest snapshot and `alpha`, then draws. It holds no world logic.
- Activity animations come from one table keyed by activity kind (`rendering/art/animations.ts`), timed in real time; humans inside a solid shelter are not drawn (D-080).
- Deer and wolves have no activity: the renderer picks their idle pictures in real time and asks `isAsleep` for the sleeping picture (D-113), and reads a wolf's bite from the rise of `satedUntil` (`rendering/art/creatureActions.ts`, D-109).
- Humans with no activity to show take a pose from `rendering/art/humanMoods.ts`: a flinch read from the change of `life.lastAttackedTick`, then `status.critical`, then an idle loop (D-109).
- Pixel art drawn in code (D-072, D-109): grids in `rendering/art/`, painted to textures at load. Sprites and terrain are 32 × 32, the shelter 96 × 96, all drawn at half scale. No image files.

## 7. UI and store (`ui/`, `app/`)

- `SimulationStore`: owns `WorldState`, the clock, the event log buffer and `selectedHumanId`. React subscribes through `useSyncExternalStore`, refreshed once per tick, not per frame.
- Panels: World View (hosts Phaser) and Time Controls, plus a dock of labelled panel buttons (`PanelDock`, D-102, replaces the D-074 icon rail) at the top right above 1100px and as a tab bar along the bottom otherwise. It opens one panel at a time, all closed on load: Human Inspector, World Status, Event Log, Creator. Above 1100px the Human Inspector panel is two columns; under 768px the open panel is a bottom sheet and the time controls move under the top bar; every panel has a close button (D-107).
- The Creator's tool stays armed only while the Creator panel is the open dock panel: closing it or opening another panel returns the tool to select, and so does Esc.
- Creator tools (V2.1): the store holds the tool mode (select, place food, move human). UI and the scene reach the world only through `issue`, `check`, `checkTile` and `pickTile`; they never mutate `WorldState`.
- No state-management library.

## 8. Dependencies

Runtime: `react`, `react-dom`, `phaser`. Dev: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `@types/react`, `@types/react-dom`. Versions: Phaser 4, TypeScript `~7.1.2` for `tsc` (`@typescript/native`), TypeScript 6 API for `typescript-eslint` (`typescript` is `@typescript/typescript6`) (D-021, D-022, D-093).

Added by D-043: `tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `@fontsource` IBM Plex Sans Thai.

Nothing else without approval: no noise, ECS, pathfinding or state libraries.

## 9. Testing strategy

| Test | What it proves |
|---|---|
| Determinism | two runs, same seed, 2 000 ticks → identical serialized state |
| Serialization | `JSON.parse(JSON.stringify(state))` continues identically |
| World validation | 200 seeds: every key location reachable |
| Knowledge boundary | a human never targets food it has not seen or remembered |
| Needs and rules | critical thirst with known water chooses Drink |
| Memory affects decisions | stale memory leads to a failed trip and a memory update |
| Social | conversation raises social need and changes affinity for both |
| Long run | 3 humans, 10 000 ticks: no crash, needs stay in range |
| Layer rule | ESLint fails if `simulation` imports `phaser` or `react` |

## 10. Future compatibility

| Future capability | V1 hook |
|---|---|
| Population growth, generations | id-keyed records, `nextId`; implemented in v2.2 (section 4.9, `V2_POPULATION_GENERATIONS.md`) |
| Creator intervention | implemented in V2.1 (section 3.1, `V2_CREATOR_INTERVENTION.md`); more command types go through the same entry point |
| Knowledge transfer, collective knowledge | memory as discrete facts |
| Historical records | event stream |
| Multiple worlds | no globals; `WorldState` is self-contained |
| Save/load | serializable state with `version`; implemented in V1 (`app/saveGame.ts`, D-050) |

Known risk: if the population grows to hundreds, per-tick perception and A* cost grows. A spatial index and path caching would fix this inside the simulation layer, without changing the layer boundaries.

## 11. Decisions

See D-013 to D-019 in `docs/decisions/DECISION_LOG.md`.
