# Shelter access: owners, kin and requests

Status: **PR 1 (#60), PR 2 (#61) and PR 3 (#66, section 10) are merged. Stages 4a to 4c are not built: a demand measurement found almost no need (section 11, D-086).** Whole plan (PR 1 to PR 3, then 4a, 4b-1, 4b-2, 4c) was approved by the owner (2026-12-18); the owner stopped it after PR 3 (2026-12-22). Each PR still needs its own detailed design note, verification and the owner's review of the diff before merge. If PR 3 measurements are worse than the agreed limits, work stops after PR 3 and the plan is reopened with the owner. Level: RED (core rules, several systems, changes D-062).

**File names and line numbers below are as they were when each part was written.** The 400-line split later moved code: `engine/config.ts` into `defaultConfig.ts`, `featureConfigs.ts`, `simConfigTypes.ts`, `configValidation.ts`; `ai/targets.ts` into `resourceTargets.ts`, `shelterTargets.ts`, `buildTargets.ts`, `routes.ts`; `engine/systems/action.ts` into `resourceWork.ts`, `restWork.ts`, `buildWork.ts`; `app/saveGame.ts` into `saveSchema.ts`, `saveUpgrades.ts`, `saveValidation.ts`, `restoreWorld.ts`. The current map is `MODULES.md`.

## 1. Goal

Today any human may rest in any shelter that has a free place (`shelterCapacity` 3, D-062). The owner wants shelters to belong to someone:

- Only the builder and the builder's kin may enter freely.
- Anyone else must ask the builder or a kin of the builder, and may be refused.
- Later, a shelter can be upgraded to hold more kin, and its look can change with its level.

## 2. Findings in the current code

| # | Finding |
|---|---|
| F1 | `Shelter` has only `id`, `kind`, `pos`, `size` (`engine/types.ts:43`). It has no owner and no level. |
| F2 | Kin data exists only in a population world: `human.life` (`motherId`, `fatherId`) and `world.population.records` are optional (`types.ts:131`, `types.ts:293`). Records outlive the dead. New Game turns population on (`app/newGameOptions.ts:103`). |
| F3 | Capacity is checked at `engine/systems/action.ts:268` (`occupantsOf(...) < config.shelterCapacity`). |
| F4 | `buildAnchors` (`ai/targets.ts:361`) lets a human build only when it knows no shelter, or every known shelter in reach is believed full. |
| F5 | Door, entry tile, ring and footprint are all derived from `pos` and `size` (`world/shelters.ts`). Footprint tiles are stamped `structure` on the map and saved. |
| F6 | Humans remember a shelter as `{ pos, size }` (`memory/memory.ts:148`). |
| F7 | Shelter art is a 3 by 3 tile set; `shelterTile(dx, dy, size)` stretches the middle, so size 5 already draws (`rendering/art/sprites.ts:34-47`). `WorldScene` draws each shelter once (`WorldScene.ts:512`). |
| F8 | `rock` is only an impassable terrain tile. `inventory` is `{ food, wood }` (`types.ts:127`). There is no stone resource and no mining. |
| F9 | `SAVE_SCHEMA` is 19 (`app/saveGame.ts:18`). The last decision is D-082. |

## 3. Confirmed rules (PR 1 to PR 3; 4a to 4c add their own below)

| # | Rule |
|---|---|
| R1 | `Shelter.builderId: string or null`. Starting shelters and shelters from old saves have `null` and stay open to everyone, exactly as today. |
| R2 | Kin of a human = parents, children, siblings and grandparents, read from `population.records` so the dead still count. Exact set is fixed in the PR 1 design note. |
| R3 | **In New Game, D-085 changes this: nobody is barred outright; a stranger only gets fewer beds (section 10).** A human may rest in a shelter if it is open (`builderId` null), or the human is the builder, or a kin of the builder, or holds a granted permission. Capacity still applies on top (`shelterCapacity`). |
| R4 | Builder dead: living kin of the builder keep access and may grant it. No living kin: the shelter becomes open. |
| R5 | A human without access, with no other shelter in reach, walks to the builder or a kin it knows and starts a conversation with a `request_shelter` intent. |
| R6 | The deciding human uses the existing relationship data and `config.social` values only. No new random draw. Same seed gives the same answer. |
| R7 | Granted: permanent permission for that shelter, kept in the requester's memory. Refused: the refusal is remembered, with a cooldown before asking again; the requester tries another shelter or builds its own, bounded by `maxShelters`. |
| R8 | New config block `shelterAccess`, absent by default (feature off). `validateConfig` rejects it when `population` is absent, the same way wolves do (`engine/config.ts:38`). |
| R9 | With the flag off, behaviour, golden hashes and balance numbers are unchanged. With it on, the same seed gives the same result. |
| R10 | No new Creator command in this work. |
| R11 | Rendering only reads the result. It never decides access. |

## 4. Plan

| PR | Scope | Gate |
|---|---|---|
| 1 | `builderId` and `level` fields, schema 19 to 20 with an upgrade for old saves (D-053), the access rule R3 and R4, `config.shelterAccess`, validation (R8), `ai/rest` and `buildAnchors` skip shelters the human may not use. Tests: flag off equals old hashes; flag on reproducible per seed; kin and dead-builder cases. | flag off by default |
| 2 | Request, grant and refuse (R5 to R7): new activity or conversation intent, memory of permission and refusal, events and log lines, UI log text. Modelled on sharing food (D-069, `social/sharing.ts`, `ai/share.ts`). Before design: read the conversation and relationship code to confirm what can drive a decision. | same flag |
| 3 | Measure over several seeds against the C4b baseline in `docs/development/PROGRESS.md`: hours resting outdoors, wolf bites, shelters built, conversations, survival. Tune. Turn the flag on in New Game only if the result is not worse than the agreed limits. If it is worse, do not turn it on; propose changes to capacity or cooldown. | owner reviews numbers |

Each PR also adds a decision (D-083 onward), updates `V1_SPEC.md` line 30 (shelter rules), `PROGRESS.md`, `TASKS.md`, and this file.

## 5. Stages after PR 3 (not built, see section 11 and D-086)

| Item | Idea | Notes |
|---|---|---|
| 4a | Upgrade levels. Capacity = `shelterCapacity` + `level` times `extraSlotsPerLevel`. The extra places are for kin of the builder only. Builder or kin upgrades with wood from their own inventory, as a build-like activity that checks the real world every work tick. Start values: `maxLevel` 2, 2 extra places per level. | capacity only, no change to the building size |
| 4b-1 | Grow the building from 3 by 3 to 5 by 5, keeping the south edge and the door fixed: new `pos` is `(x-1, y-2)`, new `size` 5. Door and entry tile do not move, so remembered routes stay valid. The extra strip and its ring must be free grass with no bush, tree, water, structure, human or deer; otherwise the upgrade stops and nothing is spent. Re-stamp `structure` tiles, update `blockArea` and validation, refresh remembered `size`. | schema bump, same-seed tests |
| 4b-2 | New art per level (level 1 larger wood roof, level 2 stone walls) in the atlas; `shelterTile` takes `level`; `WorldScene` redraws a shelter when its level or size changes. | owner reviews the pixel art |
| 4c | Stone resource: `inventory.stone`, a `mine` activity on `rock` tiles that turns a mined-out tile into grass (like D-073), memory and perception of rock, cost `{ wood, stone }` for level 2. Check flood fill and `worldAnchor` after rocks open. | its own RED gate, its own schema bump |

## 6. Risks

| Risk | Handling |
|---|---|
| Refused humans rest outdoors and wolves kill more | PR 3 measures it before the flag goes on in New Game |
| Seven PRs in one feature | The whole plan is approved, but PR 3 is a stop point: 4a to 4c start only if the measurements pass |
| World without population has no kin | Config validation rejects the flag without `population` (R8) |
| PR 2 design depends on code not yet read | Read conversation and `share.ts` before designing PR 2 |
| Creator `move_human` could place a human in a shelter it may not use | Check in the PR 2 design; a human is only moved, not made to rest, so likely no issue |
| Wood and stone competition with building new shelters | Measure in PR 3 and again before 4a |

## 7. Verification (every PR)

Unit tests, `tsc`, lint, build, same-seed replay with the flag on and the old golden hashes with it off, and the measurement table for PR 3. Report commands and results; do not claim a pass without running.

## 8. PR 1 design

Status: design approved by the owner on 2026-12-18 with Q1 = yes (co-parents are kin) and Q2 = yes (humans know at once which shelters they may use); see 8.1 and 8.9. Written against `main` at 592e640. Every claim below was checked in the code; line numbers are from that commit.

### 8.0 Checks of the plan against the code

| Plan text | Code | Effect on the design |
|---|---|---|
| R8: wolves are validated at `engine/config.ts:38` | Line 38 is the `WolfConfig` comment. The check is `validateWolves`, `config.ts:523-527`, called from `validateConfig` at `config.ts:471`. | Copy `validateWolves`. |
| F6: memory shelter at `memory.ts:148` | `Place` is `memory.ts:10-21`. A shelter place is written by `observeShelters` (`memory.ts:206-221`, which keeps only `fullSeenTick` when it rewrites the place) and by `workBuild` (`action.ts:337`). | Do not add fields to `Place` in PR 1. |
| F4: `buildAnchors` at `targets.ts:361` | It is at `targets.ts:371`. | None. |
| Plan says "`ai/rest`" | No such module. Rest target choice is `restPlan` (`ai/targets.ts:343`), called from `priority.ts:45` (urgent) and `utility.ts:241` (utility). | Change `restPlan`. |
| PR table: "`ai/rest` and `buildAnchors` skip shelters the human may not use" | `ai/targets.ts:1` says "Nothing here reads the world". `DecisionInput` (`ai/decide.ts:15-31`) has no world, no `population` and no structures. AI cannot evaluate R3 by itself. | The decision system computes the barred shelters and passes them in `DecisionInput` (8.4). This is a design choice. It is open question Q2. |
| R2 lists parents, children, siblings and grandparents | Kinship must be symmetric. The existing birth rule B7 (`human/birth.ts:35-42`) also counts grandchildren. | Kin = B7 set, grandchildren included (8.1). |
| R2 kin set | Two humans who had a child together are not kin under R2 or B7. | A builder's mate is barred from the builder's shelter. Open question Q1. |
| Plan: update `V1_SPEC.md` line 30 | The shelter rule is spread over lines 29 (capacity 3, D-062) and 30 (solid shelters, D-080). | Update both lines. |
| R9: golden hashes unchanged with the flag off | `tests/simulation/golden.test.ts` hashes the whole world JSON (lines 68-116). Two new fields on every shelter change every hash. | Leave the two keys out of the hash, as was done for wood (`WOOD_KEYS`, golden.test.ts:37). Do not retake the constants (8.6). |

### 8.1 Kin (R2)

Kin of `a` and `b`, with `a !== b`, is true when any of the following holds:

1. `b` is a parent of `a`, or `a` is a parent of `b`.
2. `b` is a grandparent of `a`, or `a` is a grandparent of `b`.
3. `a` and `b` share at least one parent. Full siblings and half-siblings both count.
4. `a` and `b` are co-parents: some record has `a` and `b` as its two parents (owner decision on Q1, 2026-12-18).

Not kin: self, aunts and uncles, nieces and nephews, and cousins. Creator `add_human` adults and founders have no parents (`population.ts:30-31`, `:93-94`), so they are kin only to their own descendants.

Data: only `world.population.records` (`LifeRecord.motherId` and `fatherId`, `types.ts:105-106`). Records are never deleted. `removeHuman` closes a record but keeps it (`life.ts:15-19`), so the dead count. `human.life` is not read: it exists only for the living. For a living human the record holds the same parent ids as `life`. Both are written once at the same place (`birth.ts:118-119` and `:131-132`, `population.ts:47-59` and `:99-111`), and `hasPopulation` (`saveGame.ts:337`) requires an open record for every living human.

Cost per call: ancestors of a human = 2 parents plus up to 4 grandparents, from 3 record lookups; rules 1 to 3 make 6 lookups and at most 12 comparisons. Rule 4 scans every record once (`Object.values(records).some`), so one call costs O(records). `createShelterAccess` therefore caches each `(human, shelter)` answer for the tick, which bounds the work to shelters x living humans scans. It makes no RNG draw and has no order dependence.

| Item | Decision |
|---|---|
| Module | New `src/simulation/human/kin.ts`. It imports types only. |
| Signature | `export function areKin(records: Readonly<Record<string, LifeRecord>>, a: string, b: string): boolean` |
| Helper | `export function hasLivingKin(world: Pick<WorldState, 'humans' \| 'population'>, id: string): boolean`. It scans living humans (`Object.values(world.humans)`, at most `maxPopulation` = 30) with `areKin`. The result does not depend on order (`some`). |
| Missing record | It has no parents. The other side can still match. |
| Birth B7 | `birth.ts:24-42` keeps its own copy in step 1. Step 1b swaps it to `kin.ts`, so there is one definition. The result is the same because records mirror `life`. Proof: the v2.2 golden hash (`golden.test.ts:136-141`) stays unchanged. If that hash moves, drop step 1b and keep both copies. |

### 8.2 Data model

| Field | Type | Default | Set where |
|---|---|---|---|
| `Shelter.builderId` | `string \| null` (required) | `null` | `workBuild`, `action.ts:335`: `builderId: human.id`. It is set always, whatever the flag: it is data only. The starting shelter, `createWorld.ts:120-125`, gets `null`. |
| `Shelter.level` | `number` (required, integer, at least 0) | `0` | It is 0 in both places. PR 1 never reads it; 4a does. |

Neither field goes into perception (`perceive.ts:110-112` copies only `id`, `pos` and `size`) or into `Place`. Memory and hearsay therefore do not change.

Save schema 20 (`saveGame.ts:18`):

1. `SAVE_SCHEMA = 20`. Add `const SHELTER_OWNERS_SCHEMA = 20`. Extend the schema comment (`saveGame.ts:20-52`): "Schema 20 adds `Shelter.builderId` and `Shelter.level`: older shelters get `null` and 0, so they stay open to everyone (R1). Older code drops a schema 20 save (one-way)."
2. In `restoreWorld`, after `unpackWorld`, add `if (file.schema < SHELTER_OWNERS_SCHEMA) upgradeToShelterOwners(world)`. For each structure that is a plain object, the upgrade runs `builderId ??= null` and `level ??= 0`. Like `upgradeFromSchema1` (D-053 style), it leaves shapes it does not know alone.
3. Add `hasShelterOwners(world)` to the check at `saveGame.ts:213`. A shelter must have `builderId` null or a string, and `level` a safe integer of at least 0. When `config.shelterAccess` is set, every non-null `builderId` must have a record in `population.records`. The reason: `undefined !== null` would silently make a shelter "owned by undefined" and barred to all, and `runsCleanly` cannot catch that.
4. A schema 1 to 19 save keeps its config. `shelterAccess` is absent, so the feature stays off.

Type-check fallout: tests are type-checked (`tsconfig.json` includes `tests`). Four `Structure` literals need the two fields: `tests/human/build.test.ts:430`, `tests/simulation/wolves.test.ts:272` (check whether it is typed), `tests/simulation/wrap.test.ts:239` and `tests/world/workSpots.test.ts:354`.

### 8.3 Config (R8)

| Item | Decision |
|---|---|
| Type | `shelterAccess?: ShelterAccessConfig` on `SimConfig`, next to `wolves` (`config.ts:153-154`). |
| Shape in PR 1 | An empty block `{}`. PR 1 has no tunable value. Its presence is the switch. `export type ShelterAccessConfig = Record<string, never> // NOSONAR S6564: PR 2 adds the request keys`. Add `export const SHELTER_ACCESS_CONFIG: ShelterAccessConfig = {}` for tests and, later, New Game. |
| Default | Absent from `DEFAULT_CONFIG`. New Game (`newGameOptions.ts:90-106`) does not set it until PR 3. |
| Helper | `export function hasShelterAccess(config: SimConfig): boolean` returns `config.shelterAccess !== undefined`. |
| Validation | `validateShelterAccess(config)`, called from `validateConfig` after `validateWolves`. Undefined: return. Not a plain object: `TypeError('shelterAccess must be an object when set, got …')`. No `population`: `Error('shelterAccess needs population: kin are read from population.records')`. |
| `mergeConfig` | No change. The block is not in `DEFAULT_CONFIG`, so `mergeConfig` (`saveGame.ts:225-238`) neither adds it nor fills it, exactly like `wolves` and `population`. |
| PR 2 keys | PR 2 adds its own keys (cooldown and similar) and requires them in validation. A PR 1 save with `{}` then fails to load. No real save can hold the block before PR 3 turns it on, so only test or dev saves are affected. |

### 8.4 Access function (R3, R4)

New module `src/simulation/world/shelterAccess.ts`:

```ts
export interface ShelterAccess {
  /** R3 and R4. Capacity is checked separately by the caller. */
  mayRest(humanId: string, shelter: Pick<Structure, 'id' | 'builderId'>): boolean
}
/** Null when `config.shelterAccess` is absent: callers then behave exactly as before. */
export function createShelterAccess(world: WorldState): ShelterAccess | null
```

Rule order in `mayRest`:

1. `builderId === null`: allowed (open; starting and old shelters).
2. `humanId === builderId`: allowed.
3. `areKin(records, humanId, builderId)`: allowed. A living kin is itself "living kin", so this covers R4's "kin keep access".
4. *(PR 2 adds "holds a granted permission" here.)*
5. Builder alive (`builderId in world.humans`): barred.
6. Builder dead and `hasLivingKin(world, builderId)`: barred.
7. Builder dead with no living kin: allowed (open).

Steps 5 to 7 depend only on the shelter. Their result is cached per shelter id inside one `ShelterAccess` object, filled on first use. Cost per tick: at most shelters × living humans × 6 lookups (5 × 30 × 6 = 900). One object is made per tick, in each system that needs it.

Access only widens. A human denied by step 5 or 6 can later be allowed by step 7. Nobody allowed by steps 1 to 3 can lose access: builderId never changes, kinship never changes, and a new kin cannot be born once no kin is alive, because the parents of any new kin would themselves be kin. Deaths run in `lifeSystem` before decisions, and births run after actions (`tick.ts:22-28`). The decision phase and the action phase of one tick therefore see the same answer.

Callers. Every reader of shelter capacity, occupancy or "full":

| Place | Today | PR 1 |
|---|---|---|
| `action.ts:261-282` `enterShelter` (capacity check, `:268`) | Enters if `occupantsOf < shelterCapacity`. Otherwise it marks `fullSeenTick`, and the human stops if the shelter was its target. | `const barred = access !== null && shelter !== null && !access.mayRest(human.id, shelter)`. A barred shelter is not entered and **does not** get `fullSeenTick`, because it is not full. Like a full shelter, the human stops if it was the target (a defensive case only, since AI never targets a barred shelter). Otherwise it rests outdoors (`targetId = null`). This case is reachable: `restPlan` returns `id: null` for a rest on the spot, and a human standing on an entry tile (solid) or on a shelter tile (not solid; Creator `move_human` can put it there, `commands.ts:115-134`) would otherwise walk in. Create the access object lazily on the first rest tick that finds a shelter. Split the function to stay under complexity 15 (S3776). |
| `ai/targets.ts:343` `restPlan` | Skips believed-full shelters. | Also skips barred shelters, before `believedFull`. |
| `ai/targets.ts:371` `buildAnchors` | See the code. | `known` = all known shelters; `usable` = known minus barred. (a) If `usable` is empty: anchors at birthplace when `known.length === 0 \|\| known.length < maxShelters`, else null. Use `if` blocks, not nested ternaries (S3358). (b) `known.length >= maxShelters`: null. This is the world-cap proxy and stays on all known shelters. (c) The "any believed full" shortcut and the loop run over `usable`. With the flag off, `usable === known`, so every branch gives the old result. Move (a) into a helper to keep complexity under 15. |
| `ai/targets.ts:302` `knowsShelter` | Used at `utility.ts:156` (rest score 1 or 0.6), `targets.ts:439` (`buildPlan` birthplace fallback) and `targets.ts:517` (hearsay lure). | Add `knowsUsableShelter(input)`. Use it at `utility.ts:156` and `targets.ts:439`. Keep `knowsShelter` for the lure: hearsay about a shelter is out of PR 1 scope. |
| `ai/targets.ts:314` `believedFull` | Reads `fullSeenTick`. | Unchanged. "Barred" and "believed full" stay separate: barred is checked first and never writes `fullSeenTick`. When a barred shelter opens (step 7), any old `fullSeenTick` keeps working as before. |
| `selectors.ts:30-35` `shelterOccupancy`, then `worldStatus.ts:45`, `WorldStatus.tsx:48` and `WorldScene.ts:529` (roof n/max) | Real occupancy. | Unchanged. Capacity stays `shelterCapacity` until 4a. R11: rendering only reads. |
| `shelters.ts:30` `occupantsOf`, `:43` `isInside`; `workSpots.ts:43` `restsOutdoors` (wolves); `birth.ts:14` `restsInShelter` | Use `activity.targetId`. | Unchanged. A barred human resting outdoors has `targetId` null, so wolves can bite it. That is intended and is measured in PR 3. |
| `memory.ts:131` `homeShelter` / `homeArea` (explore range, lonely walk home, `knowledge.ts:81`) | Nearest known shelter. | Unchanged in PR 1. A barred shelter can still be "home". Known limitation; see 8.9. |

How AI learns access: `DecisionInput` gets an optional `barredShelters?: ReadonlySet<string>`. `decisionSystem` (`decision.ts:9-36`) makes one `ShelterAccess` per tick. For each human it fills the set with the ids of every structure where `mayRest` is false. With the flag off, the field is absent and nothing is computed. The spread at `decision.ts:33` carries it. In `targets.ts`, add `const barred = (input, id) => input.barredShelters?.has(id) === true` (S6582 style). The human thus knows at once whose shelter it may use and when a builder's family has died out. That is family knowledge, not seen facts (Q2).

### 8.5 A human already inside when access changes

Access only widens (8.4), so PR 1 never has to evict anyone:

- A human who got in was allowed at entry: open, builder or kin. None of these can be lost.
- Builder dies: kin inside stay. Open shelters stay open.
- Creator `remove_human` of the builder is a death like any other (`commands.ts:193-203`).
- Creator `move_human` sets the human idle (`commands.ts:126`), so the human leaves the shelter. Its next rest goes through `enterShelter` and the access check.

`enterShelter` runs only on the first rest tick (`action.ts:226`). No re-check is needed while resting. If a later PR adds revocation, that PR must add the re-check.

### 8.6 Determinism and R9

- Flag off: `createShelterAccess` returns null, `barredShelters` is absent, and `usable === known`. No new RNG draw is made, no loop order changes, and the number of `picker.consider` calls (one noise draw each, `utility.ts:73`) is the same in every branch. The only state difference is the two new fields on each shelter.
- Golden hashes: add `builderId` and `level` to the left-out keys in all five hash functions in `golden.test.ts`. Today `joinedRunHash` and `v22RunHash` leave out only `creator`. Keep all eleven constants. Neither key name appears anywhere else in the saved world (checked with grep: `level` is used only by store zoom, which is not part of the world). Unchanged constants prove that behaviour is unchanged.
- Flag on: kin and access use only records, the humans map and `Set` lookups. No draw is made and no result depends on iteration order (`some` and `has` only). The barred set is a `Set`, never iterated in a way that matters. Same seed gives the same world.

### 8.7 Test plan

| File | Cases |
|---|---|
| `tests/human/kin.test.ts` (new) | Parent and child, both ways. Grandparent and grandchild, both ways. Full siblings and half siblings. Not kin: self, cousin, aunt, co-parents, two founders. A dead relative is still kin (`removeHuman`, then check). A missing record returns false. `hasLivingKin` true and false. |
| `tests/world/shelterAccess.test.ts` (new) | The rule table 8.4 row by row: open; builder; kin; stranger with the builder alive; builder dead with living kin (stranger barred, kin allowed); builder dead with no living kin (open). Flag off gives `createShelterAccess` null. Access only widens over a scripted run. |
| `tests/world/shelterInside.test.ts` or `solidShelter.test.ts` (extend) | A barred human resting on the entry tile rests outdoors: `targetId` null and no `fullSeenTick`. A kin human is turned away when the shelter is full: `fullSeenTick` set, so capacity still applies (R3). A kin human inside keeps resting when the builder dies. A non-solid shelter: the Creator moves a stranger onto a shelter tile, it rests on the spot, and it is not inside. |
| `tests/human/build.test.ts` (extend) | A built shelter has `builderId` equal to the builder's id and `level` 0. The starting shelter has `null` and 0. A test fixture world ignores the flag. |
| `tests/human/buildAnchors.test.ts` (extend) | `restPlan` skips a barred shelter and picks the next one. Only barred shelters known: anchor at the birthplace. A barred shelter and a usable full one: anchors only round the usable one. `maxShelters` barred shelters known: null. Each case with the flag off gives the old answer. |
| Config tests (in `shelterAccess.test.ts`) | Throws `shelterAccess needs population`. Throws a TypeError for a non-object. Accepts `{}` with population. `DEFAULT_CONFIG` has no `shelterAccess`. |
| `tests/app/saveGame.test.ts` (extend) | A schema 19 save, made by deleting both fields, loads with `null` and 0 and runs. A flag-on world round-trips at schema 20 and continues tick for tick (as at line 52). A save is dropped for a non-string `builderId`, a level of -1 or 0.5, or, with the flag on, a `builderId` with no record. A schema 18 save still loads (line 695). |
| `tests/simulation/golden.test.ts` | Key filter only. Constants unchanged. |
| `tests/simulation/shelterAccess.test.ts` (new, may be `.long`) | Same-seed replay with the flag on: v2.2 New Game config plus `SHELTER_ACCESS_CONFIG`, two runs of 3000 ticks deep-equal. A save and reload at tick 1500 continues equal. A wiring check: a scripted scene where a stranger is barred, so the flag is proven to do something without depending on a seed. |

### 8.8 Implementation steps

Each step ends green on `npm run typecheck`, `npm run lint` and `npm run test:quick`.

| # | Step | Files |
|---|---|---|
| 1 | `kin.ts` plus tests, not yet wired in. | `src/simulation/human/kin.ts`, `tests/human/kin.test.ts` |
| 1b | **Skipped.** `birth.ts` B7 keeps its own copy: the shared `areKin` now counts co-parents (Q1), and a birth rule that did would forbid a couple's second child. | none |
| 2 | `builderId` and `level` on `Shelter`; set them in `createWorld` and `workBuild`; update the test fixtures; add the golden key filter. All golden constants must stay unchanged. | `engine/types.ts`, `engine/createWorld.ts`, `engine/systems/action.ts`, 4 test files, `golden.test.ts`, `build.test.ts` |
| 3 | Schema 20: upgrade and validation, plus tests. | `app/saveGame.ts`, `tests/app/saveGame.test.ts` |
| 4 | Config: the `ShelterAccessConfig` type, `SHELTER_ACCESS_CONFIG`, `hasShelterAccess`, `validateShelterAccess`, plus tests. | `engine/config.ts`, `tests/world/shelterAccess.test.ts` |
| 5 | `shelterAccess.ts` (`createShelterAccess`) plus the rule-table tests. | `world/shelterAccess.ts`, same test file |
| 6 | `enterShelter` checks access. Action tests. | `engine/systems/action.ts`, shelter tests |
| 7 | `DecisionInput.barredShelters`; fill it in `decisionSystem`; change `restPlan`, `buildAnchors`, `knowsUsableShelter`, `considerRest` and the `buildPlan` birthplace check. AI tests. | `ai/decide.ts`, `engine/systems/decision.ts`, `ai/targets.ts`, `ai/utility.ts`, `buildAnchors.test.ts` |
| 8 | Flag-on same-seed and save tests. Full `npm test`, `npm run build`. Run `npm run balance:fast` with the flag off to confirm the numbers did not change. | `tests/simulation/shelterAccess.test.ts` |
| 9 | Docs. | see below |

Docs: `DECISION_LOG.md` D-083 (owners, kin set, access rule, flag off, schema 20; amends D-062 and D-080 "anyone may enter" for worlds with the flag). `V1_SPEC.md` lines 29-30. `PROGRESS.md`, `TASKS.md` (new task id). `ARCHITECTURE.md` and `MODULES.md`: `human/kin.ts`, `world/shelterAccess.ts`, and `DecisionInput.barredShelters` as a world-derived input. `TESTING.md` if it lists the golden filter. This file: status line.

Repo rules the code could trip: S3358 in the `buildAnchors` branch (use `if`). S3776 in `buildAnchors` and `enterShelter` (split into helpers). S6582 (`input.barredShelters?.has(id) === true` and `access?.…`). S6564 on `ShelterAccessConfig` (NOSONAR with the reason). S2933 (`readonly` cache fields if a class is used; prefer a closure). S4138 (`for...of`). No `localeCompare`: nothing is sorted by new code.

### 8.9 Risks, open questions, contradictions

Risks:

| Risk | Handling |
|---|---|
| Strangers rest outdoors more often, so wolf bites rise. | Flag off until PR 3 measures it. |
| A barred shelter can still be a human's "home" (`homeShelter`), so a stranger stays near a shelter it cannot use. | Measure in PR 3. If it matters, PR 2 or later makes `homeShelter` skip barred shelters. That needs `barredShelters` inside memory-level code, so it was left out of PR 1. |
| `maxShelters` = 5 for up to 30 humans: few families can own a shelter, and the rest build until the cap and then rest outdoors. | PR 2 requests are the intended relief. Measure in PR 3. |
| Step 1b changes birth code. | Guarded by the v2.2 golden hash. Revert if the hash moves. |
| Instant knowledge of access (Q2) is less realistic than finding out at the door. | Cheap and deterministic. PR 2 must still put `builderId` into perception or memory, so that a human knows whom to ask. |

Open questions for the owner:

- **Q1 (decided 2026-12-18: yes).** Co-parents count as kin, so a mother is not barred from the father's shelter. Rule 4 in 8.1. The agent had recommended no; the owner decision stands.
- **Q2 (decided 2026-12-18: yes).** Humans know at once which shelters they may use, through `DecisionInput.barredShelters` (8.4).

Plan and code contradictions, stated plainly:

1. AI cannot "skip shelters the human may not use" from memory as the code stands. Access needs world data that the AI layer does not read. PR 1 passes it in `DecisionInput` (Q2).
2. R2's list omits grandchildren. A symmetric kin rule must include them, as B7 already does.
3. Line references in R8, F4 and F6 are off (8.0). "`ai/rest`" is `restPlan` in `ai/targets.ts`.
4. Golden hashes can stay "identical" only by leaving the new keys out of the hash, the way wood was handled. Without that, the hashes change even though behaviour does not.

## 9. PR 2 design

Status: **approved by the owner (2026-12-18), "ตามแนะนำ" on all seven questions, with the review fixes in 9.11.** Written against `feat/shelter-access` at 00c8458 (PR 1 committed). Every file, function and line number below was checked in that commit. Question numbers are `PR2-Q1` to `PR2-Q7` (they are not the PR 1 questions in section 8).

### 9.0 Checks of the plan against the code

| Plan text | Code | Effect on the design |
|---|---|---|
| PR 2 row: "read the conversation and relationship code to confirm what can drive a decision" | The only relationship data is `HumanMemory` (`memory.ts:24-35`): `affinity` (-100..100), `familiarity` (0..100), `lastInteractionTick`, `lastSharedTick`. There is no trust or bond field. "Trust" is only `knowledge.trustPerAffinity`, which turns affinity into hearsay confidence (`heard.ts:29-31`). `bond` is a birth helper that sets affinity (`birth.ts:86`). | The grant rule reads `affinity` and `familiarity` only (9.3). |
| R5: the requester "walks to the builder or a kin it knows" | AI approaches only humans in view. `socializeTargets` and `shareTargets` read `percepts.humans` (`social.ts:61`, `share.ts:17`). A human inside a solid shelter is never seen (`perceive.ts:127`). | Asking is limited to a host in view, as with talking and sharing. Q4. |
| R5: "starts a conversation with a `request_shelter` intent" | A conversation is invite, answer, converse (`conversation.ts:79-150`, `social.ts:116-156`). The answer draws a noise value (`social.ts:153`) and the end draws affinity noise and fact choices (`conversation.ts:228-240`). | The request rides on the existing Socialize. No new draw is added (R6), but the existing draws run for each request conversation, so the stream moves when the flag is on. Q1 offers the simpler sharing-style alternative. |
| R7: the grant is "kept in the requester's memory" | Access is world truth, checked in the action phase (`enterShelter`, `action.ts:269-292`, via `mayEnter`, `:255-258`). `barredShelterIds` (`shelterAccess.ts:64-71`) already derives the AI's view from `mayRest`. | The grant is stored on the shelter, so `mayRest` sees it and the AI learns it for free. The requester also gets an experience for the story. This departs from R7's wording. Q2. |
| 8.9 risk: "PR 2 must still put `builderId` into perception or memory, so that a human knows whom to ask" | `DecisionInput` already carries family knowledge (`barredShelters`, `decide.ts:36`). | Not needed. Hosts go through `DecisionInput.shelterHosts` (9.4), the same kind of knowledge as Q2. |
| 8.3: "A PR 1 save with `{}` then fails to load" | `mergeConfig` validates before any upgrade (`saveGame.ts:211`, `:244`). | Better: `mergeConfig` fills missing `shelterAccess` keys from `SHELTER_ACCESS_CONFIG` when the block is present. Old test and dev saves then load. |
| R6: "`config.social` values only" | PR 2 needs its own thresholds. | New keys go in `config.shelterAccess` (9.6). |
| 6 risk: Creator `move_human` | `move_human` ends the conversation as interrupted, then sets the human idle (`commands.ts:123-126`). | An interrupted request gets no answer (9.3). No other issue. |
| Status line at the top of this file | It still says "not committed" and "No code has changed". PR 1 is commit 00c8458. | Fix the status line in step 8 (docs). |

### 9.1 Reuse and add

| Reuse as is | Change | Add |
|---|---|---|
| Invite, answer and converse flow (`advanceSocialize`, `advanceConversation`, `answerInvitation`); `approachRoute` (`social.ts:25-38`); `knowHuman`, `remember`; `createShelterAccess`, `barredShelterIds`; `areKin`; `begin`; picker in `utility.ts` | `endConversation` (`conversation.ts:210-262`): one call at the end. `continueSocialize` (`social.ts:105-109`): keep the request when it re-routes. `mayRest` (`shelterAccess.ts:47-56`): guest step. `observeShelters` (`memory.ts:217-218`): keep `refusedTick`. `decisionSystem`: fill `shelterHosts`. `decideByUtility`: `considerAsk`. `mergeConfig`, `hasShelterOwners`, `SAVE_SCHEMA`. | `social/shelterRequest.ts` (grant or refuse, world side). `ai/askShelter.ts` (whom to ask, AI side), modelled on `share.ts`. Two events, four experience types, UI text. |

Food sharing (D-069) is the model for the split: the AI chooses and walks, the action phase decides from world truth, both memories get an experience, one event per outcome.

### 9.2 Data model

| Field | Type | Where | Notes |
|---|---|---|---|
| `Shelter.guestIds` | `string[]`, optional | `types.ts:43-56` | Living humans the family let in. Absent until the first grant, so a world with the flag off is byte for byte the same JSON, and the golden filter needs no new key. Kept sorted with `compareIds` (`pairs.ts:5-7`) and free of duplicates. |
| `Place.refusedTick` | `number`, optional | `memory.ts:10-21` | Requester's memory: last tick it was refused for this shelter. `observeShelters` rewrites the place (`memory.ts:217`) and today keeps only `fullSeenTick` (`:218`); it must keep `refusedTick` the same way. |
| `Activity.askShelterId` | `string`, optional | `activity.ts:3-55` | Set only on the requester's `socialize` and, after acceptance, on its `converse`. The spread at `conversation.ts:114` carries it into `converse`. `continueSocialize` builds a new activity with `begin` (`social.ts:106`) and must copy it. |
| Experiences | `{ type: 'granted_shelter' \| 'was_granted_shelter' \| 'refused_shelter' \| 'was_refused_shelter'; withId: string; placeId: string }` | `memory.ts:88-103` | Story and Inspector only. Decisions never read experiences (the cap can push them out). |
| Events | `human.shelter_granted` and `human.shelter_refused`, actors `[host, requester]`, `data: { shelterId }` | `types.ts:144-206` | Same actor order as `human.declined` (`types.ts:156-157`). |

Grants, revocation and death:

- A grant is permanent (R7). There is no revocation in PR 2, so "access only widens" (8.4, 8.5) still holds and nobody inside is ever sent out.
- A grant belongs to the shelter, not to the host. It survives the death of the builder and of the host. If the whole family dies the shelter opens anyway (step 7), so the grant no longer matters.
- Dead guests are dropped from `guestIds` when the next grant is written for that shelter (filter on `id in world.humans`). The list is therefore bounded by the living (at most `maxPopulation`). Nothing else prunes it: a dead guest's id is never reused, so a stale entry is harmless.
- A refusal is per shelter, not per host. After a refusal the requester does not ask any family member about that shelter until `refusalCooldownTicks` have passed. It may ask about another shelter at once.

Save schema 21:

1. `SAVE_SCHEMA = 21`. Add `const SHELTER_REQUESTS_SCHEMA = 21` and a schema comment: "Schema 21 adds the optional `Shelter.guestIds`, `Place.refusedTick` and `Activity.askShelterId`, and request keys in `config.shelterAccess`. An older save has none, which means nobody is a guest, so it needs nothing. Older code drops a schema 21 save (one-way)." The bump stops schema 20 code from loading a save and silently losing every guest.
2. Upgrade: no data upgrade is needed (all fields optional). The config is handled in `mergeConfig` (`saveGame.ts:233-246`): when the saved `shelterAccess` is a plain object, merge `SHELTER_ACCESS_CONFIG` under it before `validateConfig`. This works for every schema.
3. `hasShelterOwners` (`saveGame.ts:331-341`) also checks `guestIds`: absent, or an array of unique strings; with the flag on, each id has a life record. `refusedTick` and `askShelterId` are not checked: a bad value only makes a request skip or fail, never breaks a tick (same as `fullSeenTick` today).

### 9.3 Grant or refuse

Where: `social/shelterRequest.ts`, `export function answerShelterRequest(world, requester, host, events): void`. `endConversation` calls it once, after `human.conversed` is pushed (`conversation.ts:253-258`) and before both humans are set idle (`:259-261`), only when all of these hold:

1. The conversation completed (`completed` true, the call from `conversation.ts:178`). An interrupted or abandoned talk gets no answer and no cooldown.
2. The initiator is the requester: `requester.activity.kind === 'converse'` and `askShelterId` is set.

World checks at answer time (world truth, as in `advanceShare`, `sharing.ts:14-25`). With a fresh `createShelterAccess(world)`:

- The shelter still exists, the host may still grant it (`mayGrant`, 9.4), and the requester is still barred (`!mayRest`). If any fails, nothing happens: no event, no memory.

Rule. The host reads its own memory of the requester, after this conversation has already updated it (`conversation.ts:228-251`):

```text
grant  when  affinity >= grantMinAffinity  and  familiarity >= grantMinFamiliarity
refuse otherwise
```

No random draw, no trait, no order dependence. The same state gives the same answer. Starting values: `grantMinAffinity` 10, `grantMinFamiliarity` 10. A stranger's first talk adds about 5 familiarity (`familiarityPerConversation`) and about 0 to 5 affinity, so a first request is usually refused. A second talk, or food received from the requester (`receiverAffinity` 8, D-069), usually tips it. Help earns trust.

Effects:

| Outcome | World | Host memory | Requester memory | Event |
|---|---|---|---|---|
| Grant | Add requester to `guestIds` (drop dead ids, keep sorted). | `granted_shelter` | `was_granted_shelter`; clear `refusedTick` on the place | `human.shelter_granted` |
| Refuse | none | `refused_shelter` | `was_refused_shelter`; `places[shelterId].refusedTick = tick` | `human.shelter_refused` |

No extra affinity change: the conversation already changed it. Capacity still applies after a grant (R3). A guest turned away at the door is marked full like anyone else.

Timing: the grant is written in the action phase. The next tick's decision sees it through `barredShelters` (from `mayRest`), so the requester's `restPlan` picks the shelter at once.

### 9.4 Access function and what the AI learns

`ShelterAccess` (`shelterAccess.ts:12-15`) gains two members:

```ts
/** Builder alive, or a living kin of the builder (R5). Never a guest: guests do not grant. */
mayGrant(humanId: string, shelter: Pick<Structure, 'id' | 'builderId'>): boolean
/** Living ids that may grant `shelter`, cached per shelter for the tick. Empty for an open shelter. */
hostsOf(shelter: Pick<Structure, 'id' | 'builderId'>): ReadonlySet<string>
```

`mayRest` rule order (8.4) gets step 4: after "kin of the builder", `shelter.guestIds?.includes(humanId) === true` gives access. It needs `guestIds` in the `Owned` pick (`shelterAccess.ts:10`). It is checked before "builder alive", so a grant outlives the builder (9.2).

`hostsOf` scans the living once per owned shelter per tick: at most 5 shelters × 30 humans `areKin` calls, cached. No draw, and `Set` membership only.

`DecisionInput` (`decide.ts:15-37`) gains:

```ts
/**
 * Per owned shelter, the living humans who may let this human in (SHELTER_ACCESS.md 9.4). Family
 * knowledge like `barredShelters`. Absent when the feature is off.
 */
shelterHosts?: ReadonlyMap<string, ReadonlySet<string>>
```

`decisionSystem` (`decision.ts:10-40`) builds this map once per tick from `access.hostsOf` for every structure with a builder, and gives the same object to every human (it does not depend on who asks). With the flag off it is absent (`access` is null at `decision.ts:13`). A grant needs no new field: `barredShelters` (`decision.ts:26`) already comes from `mayRest`.

### 9.5 Choosing to ask

New `ai/askShelter.ts`, modelled on `share.ts`:

```ts
/** Hosts in view to ask, each with the shelter to ask about and a route. Empty when the feature is off. */
export function askTargets(input: DecisionInput): { id: string; shelterId: string; path: TilePos[]; affinity: number }[]
```

A human asks only when all hold:

1. `input.shelterHosts` is present (flag on).
2. It wants a shelter: `energy < ai.buildBelowEnergy` (the same threshold as building, `targets.ts:383`). No new key.
3. It has no usable shelter in reach: no known shelter that is not barred, not believed full, and within `shelterSteps` (the `restPlan` test, `targets.ts:353-361`). Export a helper from `targets.ts`, `reachableShelters(input, barred: boolean)`, so `shelterRoute` (`:344-347`) and the alarm factor are reused.
4. Candidate shelters: known, barred, within reach, and not refused within `refusalCooldownTicks` (`place.refusedTick`).
5. Candidate hosts: in `percepts.humans`, in `shelterHosts.get(shelterId)`, not occupied, cooled down (`retryAfterTicks`), with an `approachRoute`. `occupied` and `cooledDown` are private in `social.ts` (`:14-18`, `:40-43`) and get exported. A host serving several candidate shelters is offered once, for the nearest shelter (ties by id). At most `social.maxCandidates` hosts are routed.

`utility.ts` gets `considerAsk(input, picker)`, called right after `considerShare` (`utility.ts:256`) so the order of other offers does not change:

```text
score = ASK_WEIGHT * (0.8 + 0.4 * sociability) * (1 + affinity / 200) - travel(path)
ASK_WEIGHT = 0.6  (a constant like BUILD_WEIGHT 0.5 and SHARE_WEIGHT 0.9)
```

Best host by score, ties to the lowest id; one `picker.consider` call, and none when `askTargets` is empty. With the flag off `askTargets` returns `[]` before any work, so the number of noise draws is unchanged. The offer is `{ ...begin(input, 'socialize', path, hostId, true), askShelterId: shelterId }`.

Interactions:

| With | Behaviour |
|---|---|
| `restPlan` | Unchanged. Asking is offered only when `restPlan` would rest outdoors. After a grant the shelter is no longer barred, so `restPlan` takes it. |
| Priority rules | Not changed. A critical energy need still rests on the spot (`priority.ts:44-47`) and ends a running request. Asking starts at `buildBelowEnergy` (70), well before critical. |
| `considerBuild` | Both are offered. `ASK_WEIGHT` above `BUILD_WEIGHT` makes a host in view win over building, which spends wood and a world slot (`maxShelters`). With no host in view, building goes on as in PR 1. |
| `considerSocial` | Separate. A request is not gated by `social.seekBelow`. |
| Mutual invitation | If the host invites the requester at the same time and has the lower id, the host leads the talk (`conversation.ts:104-106`) and the request is dropped. The requester may ask again after `retryAfterTicks`. Accepted. |
| Declined invitation | Normal `declined`/`was_declined`, `lastInteractionTick` set. Not a refusal of shelter, no `refusedTick`. |
| `homeShelter` | Unchanged (8.9 risk stays). A barred shelter can still be "home", which keeps the stranger near its family: that helps asking. Revisit in PR 3. Q5. |
| `move_human` | Interrupts the talk (`commands.ts:123`): no answer. |

### 9.6 Config

`ShelterAccessConfig` (`config.ts:44`) becomes an interface. The `NOSONAR S6564` comment goes away.

| Key | Type | Start value | Validation |
|---|---|---|---|
| `grantMinAffinity` | number | 10 | finite, -100..100 |
| `grantMinFamiliarity` | number | 10 | finite, 0..100 |
| `refusalCooldownTicks` | integer | 1440 (one day) | integer, at least 1 |

`SHELTER_ACCESS_CONFIG` holds the start values. `validateShelterAccess` (`config.ts:550-556`) checks them after the object and population checks. Tests that write `shelterAccess: {}` (`tests/world/shelterAccess.test.ts:57`) need the full block, or rely on `mergeConfig` only where a save is restored.

### 9.7 Implementation steps

Each step ends green on `npm run typecheck`, `npm run lint` and `npm run test:quick`; the golden constants never change.

| # | Step | Files |
|---|---|---|
| 1 | Config keys, defaults, validation, `mergeConfig` fill; update tests that use `{}`. Config tests. | `engine/config.ts`, `app/saveGame.ts`, `tests/world/shelterAccess.test.ts` |
| 2 | Types only: `guestIds`, `refusedTick`, `askShelterId`, four experiences, two events; Thai text in `EventLog.tsx` and `HumanInspector.tsx` (the switch at `HumanInspector.tsx:399-432` has no default, so typecheck forces it); `observeShelters` keeps `refusedTick`. | `engine/types.ts`, `memory/memory.ts`, `human/activity.ts`, `ui/EventLog.tsx`, `ui/HumanInspector.tsx` |
| 3 | Schema 21 and `hasShelterOwners` guest check. Save tests. | `app/saveGame.ts`, `tests/app/saveGame.test.ts` |
| 4 | `mayRest` guest step, `mayGrant`, `hostsOf`. Rule-table tests. | `world/shelterAccess.ts`, `tests/world/shelterAccess.test.ts` |
| 5 | `answerShelterRequest` and the call in `endConversation`. Scripted tests: grant, refuse, cooldown written, interrupted talk gives nothing, requester no longer barred gives nothing, dead guests pruned. | `social/shelterRequest.ts`, `social/conversation.ts`, new `tests/social/shelterRequest.test.ts` |
| 6 | `DecisionInput.shelterHosts`, filled in `decisionSystem`; `askTargets`; export `occupied`, `cooledDown`, `reachableShelters`; `continueSocialize` keeps `askShelterId`; `considerAsk`. AI tests. | `ai/decide.ts`, `engine/systems/decision.ts`, `ai/askShelter.ts`, `ai/social.ts`, `ai/targets.ts`, `ai/utility.ts`, new `tests/human/askShelter.test.ts` |
| 7 | Flag-on replay and save tests (extend `tests/simulation/shelterAccess.test.ts`). Full `npm test`, `npm run build`, `npm run balance:fast` with the flag off (numbers unchanged). | tests |
| 8 | Docs: D-084, `V1_SPEC.md` lines 29-30, `PROGRESS.md`, `TASKS.md` (T-045 PR 2), `MODULES.md` (`social/shelterRequest.ts`, `ai/askShelter.ts`, `shelterHosts`), this file's status line and 9. | docs |

Repo rules to watch: S3776 in `endConversation` (keep the request in its own function, call it with one `if`) and in `askTargets` (split candidate shelters and hosts). S6582 (`shelterHosts?.get(id)`, `guestIds?.includes(id) === true`). S2871 and no `localeCompare` (sort guests with `compareIds`). S4138 (`for...of`). S3358 (no nested ternary in the score).

### 9.8 Tests

| File | Cases |
|---|---|
| `tests/world/shelterAccess.test.ts` | Guest may rest; guest keeps access after the builder dies; guest of a shelter whose family died out (open anyway). `mayGrant`: builder yes, living kin yes (also while the builder lives), guest no, stranger no, dead builder no. `hostsOf` empty for open shelters. Config: each new key rejected when out of range; `DEFAULT_CONFIG` still has no `shelterAccess`. |
| `tests/social/shelterRequest.test.ts` (new) | Scripted conversation to completion: grant at the threshold, refuse just below each threshold. Grant writes `guestIds` sorted, both experiences, one event; refuse writes `refusedTick`. No answer when interrupted, when the host is no longer a host, or when the requester is no longer barred. |
| `tests/human/askShelter.test.ts` (new) | Asks the builder in view when every known shelter in reach is barred. Asks a kin when the builder is out of view. No offer: flag off, energy above `buildBelowEnergy`, a usable shelter in reach, refused within cooldown, host occupied, host not cooled down. Offer carries `askShelterId`; `continueSocialize` keeps it on re-route. Ties go to the lowest id. |
| `tests/world/shelterAccessAction.test.ts` (extend) | After a grant the requester enters on its next rest. A guest is turned away when full (capacity still applies, `fullSeenTick` set). |
| `tests/app/saveGame.test.ts` (extend) | A schema 20 save with `shelterAccess: {}` loads and gets the start values. A world with guests and a refusal round-trips at schema 21 and continues tick for tick. A save is dropped for a non-array `guestIds`, a duplicate guest, or (flag on) a guest with no record. |
| `tests/simulation/golden.test.ts` | No change at all. All constants unchanged proves the flag-off path is untouched. |
| `tests/simulation/shelterAccess.test.ts` (extend, may be `.long`) | Flag on, v2.2 New Game config: two runs deep-equal; save and reload mid-run continue equal. Wiring check on a scripted scene: a stranger asks, is refused, talks again, is granted and enters, so the test does not depend on a seed producing a request. Count `shelter_granted` and `shelter_refused` over a seed for the PR 3 baseline. |

### 9.9 Risks

| Risk | Handling |
|---|---|
| Guests crowd the builder's kin out of a 3-place shelter. | No guest cap in PR 2. PR 3 counts kin turned away at the door. Q3. |
| Request conversations add RNG draws (answer noise, affinity noise, facts), so a flag-on run diverges early from a flag-off one. | Expected. R6 forbids a new draw in the decision, which holds. Same seed still gives the same world. |
| Thresholds too high: nobody is ever granted, and PR 2 changes nothing. Too low: everyone is granted, and ownership means little. | Start values from the arithmetic in 9.3; PR 3 measures grants, refusals and hours outdoors and tunes. |
| `continueSocialize` or another path drops `askShelterId`. | Test in 9.8; the field is copied in the one place that rebuilds the activity. |
| A host resting inside a solid shelter is invisible and cannot be asked at night. | Accepted: matches talking and sharing (D-080). Asking starts at energy 70, usually before the family goes in. |
| `endConversation` grows past complexity 15. | The request is one guarded call to a separate function. |

### 9.10 Questions for the owner (all answered: recommendation accepted)

In the text above, Q1 to Q7 mean `PR2-Q1` to `PR2-Q7`.

- **Q1. How the request happens.** (a) Ride on the existing conversation: invite, accept, talk, then the host answers. Matches R5. More realistic, and the talk itself can raise affinity enough to tip the answer. Reuses tested code, but touches `conversation.ts` and `social.ts`. (b) A new `ask_shelter` activity like `share_food`: walk up, answer at once, no talk. Simpler and fewer draws, but no conversation, which contradicts R5. **Recommendation: (a).**
- **Q2. Where a grant lives.** (a) On the shelter (`guestIds`), the world truth that `enterShelter` and `barredShelterIds` read; plus an experience in both memories. (b) In the requester's memory only, as R7 says; then the action phase would decide access from a belief, and `observeShelters` and saves must protect it. **Recommendation: (a); R7's wording is amended to "kept on the shelter, and remembered by the requester as an experience".**
- **Q3. Guest cap.** Unlimited guests, or at most N per shelter? **Recommendation: no cap in PR 2; measure kin turned away in PR 3, add `maxGuests` then if needed.**
- **Q4. Whom to ask.** Only a host in view (as talking and sharing work), or also walk to a host's last remembered position? **Recommendation: in view only. Walking to a remembered position is a new kind of search with no model in the code.**
- **Q5. `homeShelter` and barred shelters.** Leave as in PR 1? **Recommendation: leave it. A barred home keeps the human near the family it can ask.**
- **Q6. Thresholds.** `grantMinAffinity` 10, `grantMinFamiliarity` 10, `refusalCooldownTicks` 1440, `ASK_WEIGHT` 0.6. **Recommendation: accept as start values; PR 3 tunes them.**
- **Q7. Who may grant.** Builder or any living kin, even while the builder lives (R5); guests never re-grant. **Recommendation: as stated.**

### 9.11 Fixes from the design review (owner approved 2026-12-18)

These override the text above where they differ.

1. **Kin index (step 4).** `areKin` calls `areCoParents`, which scans all of `population.records`; records are never deleted, so `hostsOf` (5 shelters x 30 humans per tick) costs more every day. `createShelterAccess` builds a co-parent index (id to set of co-parent ids) once per tick, and `mayRest`, `mayGrant` and `hostsOf` use it. Same answers as `areKin`: a test compares both over a generated family tree. Measure the tick cost in PR 3.
2. **Flag-off proof (step 7).** `npm run balance:fast` prints no numbers, so it is not evidence. The proof that the flag-off path is untouched is the golden hashes with every constant unchanged. Do not claim "balance numbers unchanged".
3. **Door counter (step 5 or 6).** New event `human.shelter_turned_away`, actors `[human]`, `data: { shelterId }`, written in `enterShelter` only when the flag is on and an allowed human is refused because the shelter is full. PR 3 uses it to count kin and guests crowded out (PR2-Q3). Without it PR 3 cannot measure.
4. **Grant yield (PR 3).** The 10/10 thresholds are a guess. PR 3 reports grants, refusals, hours outdoors and the number of requests per seed. Few grants is a PR 3 stop-point finding, not something to tune around.
5. **No asking an enemy.** New key `askMinAffinity` (number, -100..100, start 0). `askTargets` skips a host whose affinity in the requester's memory is below it, so a human who dislikes the family builds its own shelter instead of being refused in turn. A stranger with no memory counts as 0 and may ask.
6. **`refusedTick` key.** `observeShelters` writes `refusedTick` only when the old place has one (no key with value `undefined`). A test checks a flag-off world JSON has no such key.
7. **Old test for schema 20 plus `{}`.** The PR 1 save test that rejects `shelterAccess: {}` becomes "loads and gets the start values" (step 3).
8. **Mutual invitation count.** The step 7 scripted test counts requests dropped by the lower-id host leading the talk, so PR 3 sees how often it happens.

## 10. PR 3: measurement and kin beds (D-085)

Method: `tests/balance/shelterAccess.balance.ts` runs one seed with the flag on and off side by side, per preset (`normal`, `hard`), 43 200 ticks. Limits fixed before measuring: outdoor-rest share up at most 15%, wolf bites up at most 25%, hunger and thirst deaths not up, shelters built not down more than 20%, conversations within 20%, tick time up at most 10%, at least one grant in every seed. Two rounds at most.

| Round | Rule | Result |
|---|---|---|
| 1 (10 seeds, grant 10/10) | D-083 and D-084 as merged | Outdoor +37% and +17%, bites -7% and +26%, 3 and 6 seeds with no grant. Failed. |
| 2 (10 seeds, grant 5/5) | thresholds lowered | Outdoor +36% and +17%, bites +32% and +41%, 4 seeds with no grant in `hard`. Failed. Doubling the grants did not move the outdoor share. |

Diagnosis (partly inferred, not proved): 242 requests started in `normal`, 43 reached the host; 28 were lost to the host's invitation (a PR 2 defect, `askShelterId` is cleared), 23 to a busy host, 18 each to the host out of view and the chase limit, and about half were unexplained. Outside kin, a human can use one or two of the five shelters, so the cost of the rule is lost choice, not too few beds.

Options designed (Opus, then prototyped on this branch behind config keys, 20 seeds each):

| Option | Outdoor `normal` / `hard` | Bites | Grants |
|---|---|---|---|
| 2 founders count as kin for access | x1.144 / x1.119 | 82 against 67 / 87 against 89 | 11 and 13 in total, 10 and 11 seeds with none: failed |
| 3 `kinReservedPlaces` 1 | x1.018 / x0.998 | 71 against 67 / 80 against 89 | none (nobody is barred) |

The owner chose option 3 and replaced the grant limit with: builders and kin must not rest outdoors more than in the flag-off arm. Result: 0.363 against 0.349 (`normal`) and 0.484 against 0.480 (`hard`); seeds worse and better 8 and 8, 6 and 8. Not met to the letter; the owner accepted it as noise. Other limits all pass (D-085). Wolf bites are about 70 to 90 per arm, so the noise is about 12%.

**Rule.** `kinReservedPlaces` of the `shelterCapacity` beds are kept for the builder, the builder's kin and guests. A stranger enters only while occupants are below `shelterCapacity - kinReservedPlaces`, is otherwise turned away at the door, remembers the shelter as full and is reported with `human.shelter_turned_away`. There is no eviction. The reservation holds while the builder or any kin is alive; once none is, `isBarred` is false for everyone, as in PR 1. Nobody is barred outright, so `barredShelters` is empty and requests do not start.

**Limits of this result.**
- The kin metric counts almost everyone as kin of some builder, so it shows that most people lose no bed, not that each family keeps its own shelter.
- The strangers' outdoor share is up 8% (`normal`) and 3% (`hard`).
- Option 3 keeps little of the ownership idea; the request system of PR 2 is idle in New Game.
- The role-swap request defect and the unexplained request losses are not fixed.
- `kinReservedPlaces` at or above `shelterCapacity` is not the PR 1 rule: it turns strangers away at the door and marks the shelter full.

## 11. Stages 4a to 4c: not built (D-086)

Step 0 asked whether a bigger shelter would matter, before any 4a design. A harness (`tests/balance/shelterDemand.balance.ts`, `BALANCE_DEMAND=1`) ran New Game worlds with the D-085 rule, 20 seeds x 43 200 ticks per preset, with no game code changed. A turn-away of a family human (builder, kin or guest) at a full shelter opens an episode; it ends when the human rests in a shelter, rests outdoors, dies, or 600 ticks pass. The same seeds gave the same counts in both runs.

| | `normal` | `hard` |
|---|---|---|
| Family turn-aways (episodes) | 110, all 20 seeds | 30, 11 seeds |
| Ended in a shelter | 108 | 20 |
| Ended resting outdoors | 2 | 10 |
| Another shelter had a free bed at the start | 109 | 27 |
| Outdoors although a bed was free elsewhere | 2 | 8 |
| Mean ticks to the end | 25 | 32 |
| Stranger turn-aways (D-085 rule, not affected by kin beds) | 1008 | 428 |
| Share of shelter-ticks with all 3 beds taken | 1.61% | 0.74% |
| Seeds that reached `maxShelters` | 12 of 20 | 11 of 20 |
| Wood of at least `buildWoodCost` carried after that | 0 to 34% of human-ticks | 0 to 39% |

Reading: a family human turned away almost always finds another bed within half a minute of game time. Only 0 (`normal`) and 2 (`hard`) of the outdoor rests came with no free bed elsewhere, so extra kin beds could have changed about 2 events in 40 world-runs. The other 2 outdoor rests in `normal` and 8 in `hard` had a free bed elsewhere; they come from the human choosing to rest outside, which an upgrade does not touch. Spare wood after `maxShelters` exists in some seeds, but its amount did not follow the number of kin turn-aways.

Limits: the run sees current behaviour, so it is a lower bound for a world with upgrades; 20 seeds per preset; `hard` has only 30 episodes. The 10 outdoor rests with a free bed elsewhere were not investigated (a choice of the human, or the full-shelter memory of `fullSeenTick`, or the role-swap loss of PR 2).

Decision (owner, 2026-12-22): stop the chain. 4a, 4b-1, 4b-2 and 4c are not built; section 5 stays as the record of the idea. `Structure.level` stays 0 and unread. Reopen this if a later change makes shelters scarcer (a smaller `maxShelters`, a larger population) or the owner wants shelters to grow for how they look and play, not for the measured need.
