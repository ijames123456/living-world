# V3 Specification

V3 moves Living World from individuals who meet toward societies. The owner chose that V3 covers three directions from `docs/vision/VISION.md`: (A) communities, (B) culture and technology, (C) economy and institutions. IDs such as D-051 refer to `docs/decisions/DECISION_LOG.md`. V1 and V2 behaviour stays valid unless a theme below says otherwise.

Status: **Draft, not approved, except theme A: its design is approved (D-104, D-105, `docs/architecture/V3_COMMUNITIES.md`).** This is a direction document, not a design. It chooses nothing the owner has not chosen. Every order, milestone name and option below is a **proposal** with its reason and trade-off. Each theme still needs its own design, owner approval, verification and tag, as V2 does (D-051).

Markers: **[verified]** = checked in the repository (`main` at `683f8ef`) when this file was written. **[unverified]** = estimate, assumption or a claim copied from another document and not checked in code.

## 1. Starting point

What V3 can build on today:

| Fact | Marker |
|---|---|
| Relationships are per pair in each human's memory: `HumanMemory` holds `affinity` (-100..100), `familiarity` (0..100), last seen position and tick. Affinity changes only through conversation. | [verified: `memory/memory.ts:26-35`] |
| Knowledge transfer (v2.0): after a conversation each side tells one first-hand fact (water, food, shelter) into `Memory.heard`. No second-hand passing. | [verified: `social/knowledge.ts`, D-053] |
| Decisions read only `DecisionInput`, never `WorldState` (D-016). | [verified, V2_SPEC X2] |
| Two goods exist: `inventory.food` and `inventory.wood`. Wood is spent on shelters. | [verified: `engine/types.ts:76-87`] |
| Shelters have no owner: `Shelter` is `id`, `kind`, `pos`, `size`. Capacity 3, at most 5 per world. | [verified: `engine/types.ts:51-57`, `config.ts:218-219`] |
| Without a starting shelter humans spawn together (D-065) and the birthplace is home until a shelter is known (D-066). Both are merged into `main` (PRs 21 and 23). | [verified: git log] |
| `Command = never`: no Creator intervention exists yet (v2.1). | [verified: `engine/types.ts:129`] |
| Population is fixed at creation (`humanCount`, 1 to 30 in New Game). No birth, no death (D-008). | [verified: `config.ts:220`, D-055] |
| `SAVE_SCHEMA` is 6 on `main`. | [verified: `app/saveGame.ts:17`] |
| Tick time at 100 humans about 28 ms (Node). | [unverified: copied from PROGRESS, not re-measured] |

Unmerged work, not in `main` or its docs, each with an open pull request [verified: `git branch --no-merged`, `gh pr list`]:

- `feat/traits` (PR #22): T-031a, three new traits (`courage`, `generosity`, `patience`) and three archetypes (D-064). D-064 exists only in that branch's decision log, although `main` already cites it (D-065 text, PROGRESS).
- `feat/share-food` (PR #24): T-031b, a human gives one food unit to a visible hungry human; off by default; `SAVE_SCHEMA` 8 [verified: branch `saveGame.ts`].
- `fix/spawn-near-water` (PR #25): spawn near water.
- `feat/animals` (PR #26): wandering deer (T-031c), `SAVE_SCHEMA` 9 [verified: branch `saveGame.ts`]. `feat/hunt` has no commit beyond it.

None of the T-031 work is in TASKS or PROGRESS as done. `feat/traits` uses `SAVE_SCHEMA` 7. The v2.1 design plans schema 4, which D-061 already took; if these branches merge first, v2.1 needs a number above 9.

## 2. Proposed order

V3 starts only after all of V2 is verified and tagged (owner decision, D-068).

**Proposal:** three milestones, in this order.

| Milestone | Theme | Reason for this place |
|---|---|---|
| `v3.0` | A. Communities | B and C both need a group to exist. A tradition is a practice shared in a group; a role or rule belongs to a group. Collective knowledge extends v2.0 hearsay directly. |
| `v3.1` | C. Economy and institutions | Builds on what already exists: two goods, building, food sharing (T-031b), `generosity` (D-064). Needs groups from `v3.0`. |
| `v3.2` | B. Culture and technology | Technology needs new actions and goods (crafting is a V1 exclusion). Traditions need transmission across generations (`v2.2`) and a group (`v3.0`) to mean anything. Largest risk to "no mandatory progression" (D-002). |

Trade-off: with C before B, exchange has only food and wood (and perhaps meat from hunting) to trade, so it may stay thin. B before C gives more goods to trade but builds technology before there are roles or groups to carry it. Alternative: split B and run tradition after A, technology last.

## 3. Theme A: Communities (`v3.0`, design approved, D-104)

**Goal.** Humans form groups through their own choices, live near each other and pool what they know. A group can grow, split or end.

**In scope (direction).** Group membership as a belief each member holds; settling near group members (approved design: around the place where the group was founded, D-105); collective knowledge as facts passed on inside a group (second-hand passing, which v2.0 excluded); group events in the Event Log; group view in the UI.

**Out of scope.** Roles, rules, leaders, ownership (theme C); traditions (theme B); conflict between groups, war, territory; any group the Creator assigns by force (needs v2.1 commands and its own decision).

**Builds on.** Pair relationships and conversation (`social/`), hearsay (`memory/heard.ts`), home shelter and birthplace (`homeShelter`, `Memory.origin`), shelter capacity and building (D-062), clustered spawn (D-065).

**Must exist first.** v2.1 and v2.2 verified and tagged (D-068). `humanCount` is 1 to 30 and fixed, so groups can form today but cannot gain or lose members through births and deaths. A measured population limit (V2_POPULATION_GENERATIONS Q2).

**Main architecture risks.**
- Where a group lives in state. A `WorldState.groups` record is easy to show but is a global truth no inhabitant perceives. Membership in each member's `Memory` keeps the knowledge boundary but can disagree between members. The design must choose and say why.
- Collective knowledge must not become a shared store that decisions read; it passes through memory and conversation only (X2).
- Pair data grows with N squared [unverified: not measured]; group detection over all pairs each tick may be too slow.
- Second-hand passing changes what is told, which D-056 marks RED.

**Open owner questions.**
- A1. Is a group an object in the world (seen by the Creator) or only beliefs of members?
- A2. Can a human belong to more than one group?
- A3. Is second-hand passing of facts approved for collective knowledge?
- A4. Minimum population this theme must work with?

## 4. Theme C: Economy and institutions (`v3.1`, proposed)

**Goal.** Humans exchange goods, take on roles by what they do, and groups hold rules that members follow or break.

**In scope (direction).** Exchange of goods between two humans (gift, then barter); roles that emerge from repeated activity (gatherer, builder, hunter if hunting lands); simple group rules as shared beliefs (for example "share food with hungry members"), with following and breaking as a choice.

**Out of scope.** Money, prices, markets, debt (V1 excludes "complex economy"); laws enforced by the simulation; government, leaders and punishment unless the owner adds them; property law beyond what the design proves necessary.

**Builds on.** `inventory.food`/`wood`, gather and build actions, `feat/share-food` (T-031b), `generosity` (D-064), groups from `v3.0`.

**Must exist first.** `v3.0`. The T-031 branches merged or dropped by the owner. A decision that lifts the V1 exclusion of "complex economy" as far as this theme needs. A decision on ownership: today nothing has an owner [verified: `Shelter` fields].

**Main architecture risks.**
- A rule that the engine enforces is world physics, not an institution. Rules must be beliefs that feed `DecisionInput`, so inhabitants decide (principle 2).
- Exchange needs a value judgement per human; a global price table breaks the knowledge boundary.
- Fixed roles assigned by archetype would be mandatory structure; roles must follow behaviour.
- The food model (D-010, D-047) was tuned for up to 30 humans who feed themselves; trade and specialization move balance.

**Open owner questions.**
- C1. Should shelters, food or tools have owners?
- C2. Exchange: gift and barter only, or a medium of exchange later?
- C3. Can members break a group rule, and what follows (affinity loss, leaving the group, nothing)?
- C4. Are roles visible labels in the UI, or only patterns the Creator reads from behaviour?

## 5. Theme B: Culture and technology (`v3.2`, proposed)

**Goal.** Groups develop habits that outlive their founders, and humans discover new ways to act on the world. Discovery, loss and stagnation are all possible.

**In scope (direction).** Technology as knowledge a human holds (not a world flag), found by experience and passed by teaching; a small set of new actions or goods unlocked by it; traditions as practices a group repeats and teaches to newcomers and children.

**Out of scope.** A fixed tech tree or ages; science as a research system; religion, myths and beliefs about the Creator (V2_CREATOR_INTERVENTION Q4 left this for later); art and language.

**Builds on.** v2.0 knowledge transfer and confidence decay, experiences in `Memory`, wood and building as the first "know-how", groups (`v3.0`), generations (`v2.2`).

**Must exist first.** `v2.2` (children to teach), `v3.0` (groups to hold traditions). A decision that lifts the V1 exclusion of crafting, culture and science for this theme.

**Main architecture risks.**
- A hard-coded unlock sequence is a mandatory progression (D-002, principle 7). Discoveries must depend on conditions and chance, and must be forgettable when nobody holds them.
- Each technology adds activity kinds, actions and items; `Activity.kind` is a closed union [verified: `human/activity.ts`] and grows with every one.
- Detecting a tradition needs behaviour history; storing history grows saves (11 MB at 30 humans, D-055).
- Discovery needs random draws; they must come from a derived stream so old seeds do not move.

**Open owner questions.**
- B1. Is technology per human knowledge (can be lost), or a group or world level once found?
- B2. First candidate technologies, or should the design propose them?
- B3. Must every tradition change behaviour, or may some be only recorded?
- B4. Split this theme (traditions earlier, technology last)?

## 5a. Theme D: Day and night (approved direction, D-098)

**Goal.** Time of day is visible and changes how humans live. The owner approved this direction (D-098), unlike themes A to C. Its design and implementation are not approved yet.

**In scope (direction).** Named periods of day and night; a darker map at night; humans sleep at night; humans see less far at night. A world without the feature behaves as before.

**Out of scope.** Weather, seasons, light sources, night-only animals.

**Proposed values (not approved).**

| Item | Proposal |
|---|---|
| Periods, 3 hours each | Day from 06:00: เช้า, สาย, บ่าย, เย็น. Night from 18:00: หัวค่ำ, ดึก, หลังเที่ยงคืน, เช้ามืด. Wording needs `thai-reviewer` and the owner's approval. |
| Sleep | 21:00 to 06:00, the existing rest held until morning. A critical need still wakes the sleeper. |
| Night vision | Radius 4 instead of 6. Kept only if a measurement of "sleep only" against "sleep and vision" supports it. |
| Energy | No extra drain at night. |
| New worlds | Start at 06:00. |
| Switch | Optional `config.dayNight`; absent means off. |

**Main risks.** [unverified: prototype of 2 to 3 seeds, or code reading]
- More humans sleep outdoors because beds are few, and wolf bites roughly double.
- A start time other than tick 0 breaks `replay()` and code that assumes the world starts at tick 0.
- Feature on changes what feeds trait drift, so drift must be measured again.

**Order.** Not placed against themes A to C: the owner decides.

## 6. Cross-theme constraints

V2 constraints X1 to X7 (`V2_SPEC.md`) stay in force. In addition:

| # | Constraint | Source |
|---|---|---|
| Y1 | Determinism: same seed, config and commands give the same world. New random draws use a derived stream (`deriveSeed`), so worlds with the feature off are unchanged. | D-015, D-061, D-063 |
| Y2 | Knowledge boundary: decisions read only `DecisionInput`. Groups, rules, roles, prices and technologies a human uses must be in its own memory. | D-016, VISION principles 4-5 |
| Y3 | Save schema: each `WorldState` change raises `SAVE_SCHEMA` and upgrades old saves. The schema numbers of the T-031 branches and v2.1 must be settled before V3 claims any. | D-050, D-057 |
| Y4 | Golden hashes and the balance run (`npm run balance`) stay unchanged with a V3 feature off; any change needs a decision. | D-053, D-056, X4-X5 |
| Y5 | No mandatory progression: no fixed order of groups, roles or discoveries; stagnation, regression and collapse remain possible. | D-002, principles 7-8 |
| Y6 | Inhabitants decide: groups, exchange, roles, rules and traditions come from their choices. The engine enforces world physics only. | Principles 2 and 6 |
| Y7 | Inhabitants do not learn of the Creator through any V3 system. | D-004, principle 9 |
| Y8 | Performance: each theme measures tick time and save size at its supported population before approval. | D-051, V2_POPULATION_GENERATIONS |

## 7. Acceptance

A V3 theme is accepted when:

1. All of V2 is tagged (D-068) and so is the previous V3 theme.
2. Its design is approved by the owner, with answers to its open questions and a list of any major architecture change.
3. Typecheck, lint, unit tests, build and the balance run pass; constraints Y1 to Y8 hold.
4. Its own metrics, defined in its design, pass on a clean tree.
5. Docs are updated: decision log, `PROGRESS.md`, `TASKS.md`, ARCHITECTURE, MODULES, TESTING.
6. The owner approves the result. A tag is made only on the owner's word.

## 8. Doc gaps found while writing this

Docs lag the code. To fix in a separate docs task, not here:

- PROGRESS and TASKS on `main` say `feat/spawn-cluster` (D-065) and `feat/seek-acquaintance` (D-066) are not merged; git log shows PRs 21 and 23 merged them.
- D-064 is cited on `main` but recorded only on `feat/traits`.
- V2_SPEC X3 says `SAVE_SCHEMA` is 3; `main` has 6. V2_SPEC X5 names `BALANCE=1 npx vitest run tests/balance`; `package.json` now has `npm run balance`.
- The v2.1 design plans `SAVE_SCHEMA` 4, which D-061 already took.
