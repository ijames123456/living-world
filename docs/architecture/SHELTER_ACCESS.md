# Shelter access: owners, kin and requests

Status: **PR 1 implemented on `feat/shelter-access` (not committed), awaiting owner review.** **Whole plan (PR 1 to PR 3, then 4a, 4b-1, 4b-2, 4c) approved by the owner (2026-12-18).** Each PR still needs its own detailed design note, verification and the owner's review of the diff before merge. If PR 3 measurements are worse than the agreed limits, work stops after PR 3 and the plan is reopened with the owner. No code has changed. Level: RED (core rules, several systems, changes D-062).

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
| R3 | A human may rest in a shelter if it is open (`builderId` null), or the human is the builder, or a kin of the builder, or holds a granted permission. Capacity still applies on top (`shelterCapacity`). |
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

## 5. Stages after PR 3 (approved, start only if PR 3 measurements pass)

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
