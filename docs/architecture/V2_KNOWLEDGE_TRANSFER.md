# V2 Design: Knowledge Transfer in Conversation

Status: **Draft, not approved.** The owner approved the theme (SPRINT_PLAN S2). This document is the design for review. No code has changed.

Markers: **[verified]** = checked in code at commit `136377f` plus the working tree. **[unverified]** = assumption or estimate, not checked in code or by a run.

## 1. Requirements and assumptions

### 1.1 Requirements

| # | Requirement |
|---|---|
| R1 | At the end of a conversation, each side can tell the other one remembered fact: a water drinking spot, a food grove (bush) or the shelter. |
| R2 | The listener stores the fact as hearsay, separate from first-hand memory, with its source (`fromId`), when it was heard, how old the speaker's knowledge was, and a confidence. |
| R3 | First-hand knowledge always wins over hearsay. Hearsay never overwrites `memory.tiles` or `memory.places`. |
| R4 | Hearsay changes behaviour only by guiding Explore. The human must still walk and see the place before it becomes first-hand knowledge. |
| R5 | The knowledge boundary holds: decisions read only `DecisionInput` (self, percepts, memory, config). The speaker chooses a fact from its own memory only. It never reads the listener's memory. |
| R6 | Deterministic: same seed + config = same run. Save and load continue identically. |
| R7 | Survival and social behaviour do not get worse than the D-049 baseline, and Explore keeps its role (section 11). |
| R8 | The Event Log and Human Inspector show what was told, heard and confirmed. |

### 1.2 Assumptions

| # | Assumption |
|---|---|
| A1 | Facts are about permanent things. Lakes never run out (D-010). Groves and the shelter do not move. So a fact can be old but never false about location. Only the food amount can be wrong. [verified: `WaterNode`, `FoodNode`, `Shelter` in `engine/types.ts` have fixed `pos`] |
| A2 | Water is not a `Place`. A human "knows water" when `memory.tiles` holds a `'water'` tile, and drinks at remembered grass beside remembered water (D-023). A water fact is therefore a drinking-spot tile. [verified: `memory.ts`, `targets.ts` `waterRoute`, `explore.ts` `besideWater`] |
| A3 | Routes exist only over remembered grass. A listener cannot walk straight to a heard place whose surroundings it has never seen. [verified: `targets.ts` `routeTo`, `search.ts`] |
| A4 | Only first-hand facts are told. Hearsay is not passed on (no relay chains) in this version. See open question Q2. |
| A5 | No new motive to seek partners for information. D-049 excluded partner-choice scoring changes (fix 5); this design keeps that. |
| A6 | "Complex knowledge transfer" is a V1 exclusion (`V1_SPEC.md`). This design is the simple form approved as the V2 theme. Language, culture, technology, Creator intervention, population and LLM inhabitants stay out. |

Note: the task brief lists `src/shared/types`; that directory does not exist. Shared simulation types live in `src/simulation/engine/types.ts` and `src/simulation/memory/memory.ts`. [verified]

## 2. Which facts can be shared

| Kind | Source in speaker memory | Fact position | Eligible when |
|---|---|---|---|
| `water` | `memory.tiles` | One remembered grass tile beside remembered water: the one nearest the speaker's remembered shelter (Chebyshev distance; ties by lower tile index). With no shelter known, nearest the speaker's position. | The speaker knows at least one drinking spot. |
| `food` | `memory.places` with `kind: 'food'` | `place.pos`, plus `placeId` | `lastKnownAmount > 0` when last seen, and seen within `knowledge.maxFactAgeTicks`. |
| `shelter` | `memory.places` with `kind: 'shelter'` | `place.pos`, `size`, plus `placeId` | Always. |

Not shared: hearsay, other humans' positions, affinity, experiences, raw tile maps.

### 2.1 How a speaker picks what to say

The speaker does not know what the listener knows (R5). It picks by its own view of usefulness, with seeded randomness so repeated conversations with one partner can cover different facts.

1. Build candidates per kind from the speaker's own memory (table above). For `food`, keep only the freshest `knowledge.foodCandidates` bushes (default 3): highest `lastSeenTick`, ties by place id.
2. If there are no candidates, say nothing and draw no random number.
3. Weight each candidate: `kindWeight[kind]` (water 3, food 2, shelter 1) split evenly among candidates of that kind.
4. Draw one `nextFloat(world.rng)` and pick by cumulative weight over candidates sorted by a stable key (`water:<index>`, `food:<placeId>`, `shelter:<placeId>`).

Both sides pick **before** either side stores anything. So a fact heard in a conversation cannot be told back in the same conversation, and the order of the two speakers does not change the outcome.

## 3. How the listener stores it

### 3.1 Data

New field `Memory.heard: Record<string, HeardFact>`, keyed by the fact key above.

```ts
export interface HeardFact {
  kind: Discovery               // 'water' | 'food' | 'shelter'
  pos: TilePos                  // drinking spot, bush tile, or shelter top-left
  placeId?: string              // food and shelter
  size?: number                 // shelter
  fromId: string                // provenance: heard from this human
  heardTick: number
  /** The speaker's lastSeenTick for the fact (water: the tick of the conversation). */
  seenTick: number
  /** 0..1 at the time it was heard. */
  confidence: number
}
```

[unverified] The speaker's memory does not record when each water tile was seen, so a water fact's `seenTick` is the conversation tick. Lakes are permanent (A1), so this is harmless.

### 3.2 Rules on hearing

| Case | Result |
|---|---|
| Listener already knows it first-hand (food or shelter: `places[placeId]` exists; water: the drinking spot tile is remembered grass beside remembered water, or any remembered water lies within `knowledge.sameWaterRadius` of it) | Redundant. Not stored. No event. Experience `heard_known` is **not** written (keeps the 20-entry experience list useful). |
| Listener already has hearsay with the same key | Keep the entry with the higher confidence; on equal confidence keep the newer `heardTick`. Not counted as new. |
| New | Store. Event `human.shared_knowledge`. Experience `heard` on the listener. |
| Store is over `knowledge.heardCapacity` | Evict the lowest effective confidence; ties by older `heardTick`, then by key. |

### 3.3 Confidence and staleness

- At hearing: `confidence = clamp(baseConfidence + trustPerAffinity * affinity, 0.05, 0.95)`, where `affinity` is the listener's affinity toward the speaker **after** this conversation's change. Defaults give 0.5 at affinity 0, 0.9 at 100, 0.1 at -100.
- Effective confidence at tick `t`: `confidence * (1 - (t - heardTick) / forgetAfterTicks)`.
- At or below 0 the entry is removed (in the memory phase, section 3.4). With defaults, hearsay lasts 2 simulated days unless confirmed.
- Hearsay with effective confidence below `minConfidence` is ignored by Explore but still listed in the Inspector until forgotten.

### 3.4 Conflict with first-hand knowledge and confirmation

In the memory phase, after `observe` writes new percepts (pipeline step 4), each hearsay entry, in sorted key order, is checked:

| Check | Result |
|---|---|
| The fact tile is now remembered (`memory.tiles[index] !== null`) and the fact holds (water: drinking spot; food or shelter: `places[placeId]` exists) | **Confirmed.** Remove the entry. Event `human.confirmed_knowledge`. Experience `heard_confirmed`. |
| The fact tile is remembered but the fact does not hold | **Refuted.** Remove the entry. Experience `heard_wrong`. [unverified] Not expected with A1; kept as a guard. |
| Effective confidence <= 0 | **Forgotten.** Remove silently. |

The `food` amount in hearsay is never written into `places`. When the listener sees the bush, `observe` writes the real amount. First-hand data is never changed by hearsay.

## 4. Effect on behaviour (Explore lure)

Hearsay acts only as a lure for Explore. No new activity and no new priority rule.

- `explorePlan` (`ai/targets.ts`) picks at most one lure from `memory.heard`:
  1. A water fact, if the human cannot yet walk to remembered water (the same test `chooseExplorePath` already makes with `reachesWater`).
  2. Otherwise a food fact, if `bushRoute` finds no bush believed to have food. [unverified] whether `bushRoute` is already computed in the same decision; if not, a cheap check of `memory.places` is enough.
  3. Otherwise none. Shelter facts lure only while no shelter is known.
  Among eligible facts: highest effective confidence above `minConfidence`, then nearest, then key.
- `chooseExplorePath` (`ai/explore.ts`) gets an optional `lure: { pos: TilePos; confidence: number } | null`. For each frontier it adds `lurePerStep * confidence * chebyshev(frontier, lure.pos)` to the cost. Nothing else changes: the D-049 home range still filters frontiers, and the noise draws stay in map order.
- The human therefore explores toward the heard place and must see it to use it. Explore keeps its meaning (section 11).

Effect on the critical-thirst rule: "thirst critical and no water known: explore" goes through `explorePlan`, so the lure applies exactly where it helps survival. [verified: ARCHITECTURE 4.5; the call path from `priority.ts` to `explorePlan` is unverified]

## 5. Effect on affinity

| Moment | Change | Default |
|---|---|---|
| A new fact is stored (section 3.2) | Listener affinity toward the speaker `+affinityPerNewFact` | 1 |
| Redundant or duplicate fact | none | |
| Confirmation on sight | none in the recommended design | see Q4 |

The new-fact bonus is applied inside `endConversation`, so "affinity is changed only by conversation" (ARCHITECTURE 4.7, `HumanMemory.affinity` doc comment) still holds. It is added to that side's `affinityChange` in the `conversed` experience and the `human.conversed` event, so the reported total stays truthful. Confidence uses the affinity after the full change.

A confirmation bonus (gratitude when the place is found) would be more believable but breaks the "only by conversation" rule. That is an owner decision (Q4).

## 6. Data structure and type changes

| File | Change |
|---|---|
| `src/simulation/memory/memory.ts` | `HeardFact` type; `Memory.heard`; `createMemory` adds `heard: {}`; `Experience` adds `{ type: 'heard' \| 'heard_confirmed' \| 'heard_wrong'; fromId: string; what: Discovery }`. |
| `src/simulation/memory/heard.ts` (new) | Pure functions: `factKey`, `effectiveConfidence`, `storeHeard`, `resolveHeard` (confirm, refute, forget). No world access. |
| `src/simulation/social/knowledge.ts` (new) | `factCandidates(memory, config)`, `chooseFact(candidates, rng)`. Reads only the speaker's `Memory`. |
| `src/simulation/social/conversation.ts` | `endConversation`: when `completed` (see Q1), choose both facts, then store both, add the affinity bonus, emit events. |
| `src/simulation/engine/systems/memory.ts` | After `observe`, call `resolveHeard`; emit `human.confirmed_knowledge`. |
| `src/simulation/ai/explore.ts`, `ai/targets.ts` | Optional `lure` parameter; lure choice in `explorePlan`. |
| `src/simulation/engine/types.ts` | `SimEvent` adds the two events (section 9); re-export `HeardFact`. |
| `src/simulation/engine/config.ts` | `social.knowledge` block (section 7). |
| `src/simulation/selectors.ts` | `getKnowledge` adds a `heard` list for the Inspector. |
| `src/app/saveGame.ts` | `SAVE_SCHEMA` 2 and an upgrade from 1 (section 8). |
| `src/ui/HumanInspector.tsx`, `EventLog.tsx`, `labels.ts` | Section 9. |

`WorldState.version` stays 1. [unverified whether the owner prefers `version: 2`; `loadWorld` checks `version === 1`, so raising it also needs a loader change.]

## 7. New config fields and defaults

Under `config.social.knowledge`:

| Field | Default | Meaning |
|---|---|---|
| `enabled` | `true` | Off gives V1 behaviour exactly; used for A/B balance runs. |
| `minConversationFraction` | `1` | Share of that conversation's planned length (D-054, `Activity.conversationTicks`) needed before facts are told. 1 = completed conversations only. |
| `kindWeights` | `{ water: 3, food: 2, shelter: 1 }` | Speaker's choice weights. |
| `foodCandidates` | `3` | Freshest bushes the speaker considers. |
| `maxFactAgeTicks` | `1440` | A bush seen longer ago than this (1 day) is not told. |
| `heardCapacity` | `8` | Hearsay entries kept per human. |
| `baseConfidence` | `0.5` | Confidence at affinity 0. |
| `trustPerAffinity` | `0.004` | Added per affinity point (0.9 at +100, 0.1 at -100). |
| `forgetAfterTicks` | `2880` | Hearsay fades to 0 over 2 days. |
| `minConfidence` | `0.2` | Below this Explore ignores it. |
| `lurePerStep` | `0.5` | Explore cost per tile of distance to the lure, times confidence. |
| `sameWaterRadius` | `6` | Water hearsay within this many tiles of remembered water is redundant. |
| `affinityPerNewFact` | `1` | Listener affinity gain per new fact. |

All values are first guesses [unverified]; T7 tunes them against section 11. No `Infinity` in state or config: JSON turns it into `null`.

## 8. Determinism, save schema and save size

### 8.1 Determinism

| Hazard | Handling |
|---|---|
| Object key order | Candidates, eviction and resolution iterate sorted keys; ties broken by key. |
| RNG draw order | One draw per speaker that has candidates, in actor order (initiator, partner), after the two affinity draws in `endConversation`. Zero draws when a speaker has no candidates. |
| Speaker order effects | Both facts are chosen before either is stored. |
| Same-tick ordering | Storing happens in the action phase; the listener's decision already ran this tick, so the lure applies from the next tick for everyone alike. Resolution runs in the memory phase in sorted human order. |
| Shared search buffers | Water candidate choice scans `memory.tiles` directly; it does not call `searchFrom`, so it cannot clobber a search in use. |
| Floating point | Only `+ * /` and `Math.min/max`; same as existing code. |

Expected consequence: with `enabled: true`, the extra RNG draws shift every later random number, so runs diverge from V1 runs of the same seed from the first completed conversation with a candidate. That is still deterministic. Balance must be compared over 20 seeds, not seed by seed. With `enabled: false` there are no draws and V1 runs are reproduced exactly (test in section 10).

### 8.2 SAVE_SCHEMA and old saves

> Update (T-032, D-057): `SAVE_SCHEMA` is now 3. Schemas 1 and 2 load; a save older than 3 gets the current `social.knowledge` block once.

`Memory` gains a field, so per D-050 `SAVE_SCHEMA` goes from 1 to 2.

| Option | Effect on an old save |
|---|---|
| Raise schema only (D-050 as written) | Old saves are dropped; the owner gets a new world. |
| **Raise schema and upgrade 1 to 2 (recommended)** | `loadWorld` accepts schema 1, sets `human.memory.heard ??= {}` for each human, then runs the existing `runsCleanly` check. A few lines; the world is kept. Experiences with old types stay valid. |

The upgrade is a small change to D-050 behaviour, so it needs owner approval (Q5). Config needs no migration: `loadWorld` already replaces `config` with `DEFAULT_CONFIG`. [verified] The save key `living-world:save:v1` stays.

### 8.3 Save size

| Item | Estimate |
|---|---|
| One `HeardFact` as JSON | about 130 chars |
| Cap: 8 entries x 3 humans | about 3 K chars |
| New experience types | none extra: experiences stay capped at 20 per human |
| Total | about +0.2% of the current 1.8 M; far under the 5 M limit |

[unverified] The 1.8 M figure is from the brief. Main growth stays `memory.tiles` (65 536 entries per human), which the recommended design does not touch. Alternative A (section 12) would fill `memory.tiles` faster: estimated up to about 2.2 M with all three humans knowing the whole map [unverified estimate: about 8 chars per tile entry].

## 9. Event Log and Human Inspector

### 9.1 Events

| Type | Actors | Data | Log text (Thai) |
|---|---|---|---|
| `human.shared_knowledge` | speaker, listener | `what: Discovery` | `{A} บอก {B} เรื่อง{DISCOVERY_LABELS[what]}` |
| `human.confirmed_knowledge` | listener, original speaker | `what: Discovery` | `{A} พบ{DISCOVERY_LABELS[what]}ตามที่ {B} บอก` |

Only new facts emit `shared_knowledge`, so the log is not flooded. Expected volume is at most 2 per conversation (93 to 430 conversations per 10 000 ticks at D-049), so the 200-event buffer is fine. `human.conversed` keeps its shape; its `affinityChange` includes the bonus.

### 9.2 Human Inspector

| Tab | Change |
|---|---|
| Knowledge (`ความรู้`) | New section "ได้ยินมา": one row per hearsay entry: kind, from whom, when heard (`formatTime`), confidence as %. Empty text: "ยังไม่เคยได้ยินอะไร". |
| Experiences | `describeExperience` adds `heard` ("ได้ยินจาก {B} เรื่อง{what}"), `heard_confirmed` ("พบ{what}ตามที่ {B} บอก"), `heard_wrong` ("ไปดูแล้วไม่พบ{what}ตามที่ {B} บอก"). The switch has no default, so the type check forces this. [verified] |

Rendering (Phaser): no change. A map marker for heard places is possible later, not in scope.

## 10. Module boundaries

- All logic is in `src/simulation` (`memory/heard.ts`, `social/knowledge.ts`, small edits in `conversation.ts`, `explore.ts`, `targets.ts`, `systems/memory.ts`). No Phaser or React import. `tests/architecture/layers.test.ts` already enforces this.
- `social/knowledge.ts` takes the speaker's `Memory` and config, not `WorldState`, so the speaker cannot read the listener's mind.
- Decisions read hearsay through `DecisionInput.memory`, which already exists. No change to the knowledge boundary.
- UI reads hearsay through `selectors.ts` only.
- Future fit: `HeardFact.fromId` and `kind` leave room for relay chains, collective knowledge and historical records without redesign.

## 11. Risk: humans learn the map too fast

Risk: shared facts remove the need to explore, especially for the Settler, and Explore loses meaning.

Built-in limits: one fact per side per completed conversation; hearsay never becomes a route (A3, R4); the lure only applies when that need has no known source; hearsay fades in 2 days; no relay.

### 11.1 Acceptance metrics

Run 20 seeds x 10 000 ticks (seeds 0 to 19 [unverified: D-049 seed list not recorded]) twice: `knowledge.enabled` false (baseline) and true.

| # | Metric | D-049 baseline | Pass with transfer on |
|---|---|---|---|
| M1 | Worst hunger or thirst critical share (any human, any seed) | 0.82% | <= 0.82% |
| M2 | Humans who reach 0 hunger or 0 thirst | none | none |
| M3 | `human.conversed` events, total over the 20 seeds | 395 measured in T-022 (the 93 to 430 in D-049 are totals, not per seed) | 316 to 474 (baseline -20% to +20%) |
| M4 | Mean explored share of the map per human at tick 10 000 | 40.8% measured in T-022 | <= baseline x 1.15 |
| M5 | Explore-seek share explorer / settler | 38% / 7% | explorer >= 30%; settler not below half its measured baseline |
| M6 | Share of told facts that later prove true (`confirmed_knowledge` / `shared_knowledge`) | 0 | between 5% and 50% |
| M7 | Seeds with at least one confirmed fact | 0 | >= 8 of 20 |

M1 to M3 guard survival and social behaviour. M4 and M5 guard Explore. M6 and M7 prove the feature does something, without dominating discovery. Bands for M3 to M7 are proposals for the owner (Q6).

T-028 result (20 seeds, HEAD `1834469`, on vs off): M1 0.21% (off 0.81%), M2 none, M3 451 (off 443), M4 41.4% (off 41.7%), M5 explorer 37.3% / settler 6.6% (off 37.6% / 6.3%), M6 37.8% (17 confirmed of 45 told), M7 10 of 20. With the first bands, M6 (denominator `discovered`, 5 626) read 0.3% and M7 needed 15. Told facts are rare (about 2 per seed), so the owner approved on 2026-12-15 the bands above: M6 is measured against told facts and capped at 50%, M7 is >= 8 of 20. One tuning round (`lurePerStep` 1, `minConversationFraction` 0.5, `maxFactAgeTicks` 2880, `sameWaterRadius` 3) changed almost nothing, so the defaults stay.

[verified] No balance script is in the repository: `tests/human/survival.test.ts` runs 5 seeds, and the D-049 numbers came from an uncommitted run. T1 adds a script so the numbers can be reproduced.

Note: the working tree has an uncommitted change moving `BUSY_PENALTY` into `config.social.busyPenalty` with the same value 0.2 [verified by `git diff`]. It should not change behaviour, but T1 must confirm the baseline matches D-049 on whatever commit it runs.

## 12. Alternatives

| | A: Direct merge | B: Hearsay lure (recommended) | C: Fact plus route |
|---|---|---|---|
| What is told | Fact written into listener `places` / `tiles` as if seen | Fact stored in `memory.heard`; guides Explore | Fact plus the speaker's route from a shared landmark (shelter), up to N tiles, written into listener `tiles` |
| Listener can walk there at once | Only if surrounding tiles are known; otherwise the fact is unusable or `tiles` must be copied too | No; explores toward it | Yes |
| Provenance, confidence, conflict | Lost or mixed into first-hand memory | Kept separately; first-hand wins | Partly; route tiles become first-hand-looking |
| Map learning speed | Fastest; high risk for M4 and M5 | Slowest; Explore stays the means | Medium to fast |
| Save size | Grows `tiles` faster (est. up to about 2.2 M) | +about 3 K | +small, but `tiles` grows faster |
| Code size | Small | Medium (2 new modules, lure) | Large (route encoding, stale tile handling) |
| Knowledge boundary | Weakens the "seen or remembered" meaning of `tiles` | Clean | Muddy: remembered tiles the human never saw |
| Fits future (relay, collective knowledge) | Poor: no source | Good | Fair |

**Recommendation: B.** It meets the theme with the least risk to Explore and survival balance, keeps first-hand memory pure, and costs almost nothing in save size. If T7 shows the lure is too weak (M6, M7 fail), raise `lurePerStep` first; consider C only after that.

## 13. Test strategy

| Test file | What it proves |
|---|---|
| `tests/memory/heard.test.ts` (new) | Store, duplicate, redundant-with-first-hand, capacity eviction order, confidence from affinity, fading, forgetting, confirmation, refutation. |
| `tests/social/knowledge.test.ts` (new) | Candidates come only from the speaker's memory; food filters (amount, age); seeded choice is stable; no draw with no candidates; both choose before storing; interrupted conversation tells nothing with default `minConversationFraction`; affinity bonus only for new facts and included in `affinityChange`; events emitted. |
| `tests/human/exploration.test.ts` (extend) | A water lure pulls the chosen frontier toward the heard spot; no lure once water is reachable; home range still applies. |
| `tests/simulation/tick.test.ts` (extend) | Determinism with transfer on: two runs, same seed, 2 000 ticks, identical JSON. `enabled: false` gives the same state as before the change (golden hash taken in T2 before the feature lands). Save round trip mid-run continues identically. |
| `tests/human/survival.test.ts` | Existing knowledge-boundary and 10 000-tick tests must still pass unchanged. |
| `tests/app/saveGame.test.ts` (extend) | Schema 1 save is upgraded and loads; schema 2 round trip; broken save still dropped. |
| `tests/balance/knowledge.test.ts` (new, opt-in) | Computes M1 to M7 for 20 seeds, on and off. Skipped unless `BALANCE=1`, so `npm test` stays fast. [unverified] runtime estimate: about 1 ms per tick for the whole world (comment in `survival.test.ts`), so about 200 s per mode. |

Commands per step: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`; T1 and T7 also `BALANCE=1 npx vitest run tests/balance`.

## 14. Proposed task breakdown

Each step ends green on typecheck, lint, tests and build.

| Step | Work | Files | Verify |
|---|---|---|---|
| T1 | Balance harness and baseline: reproduce D-049 numbers, add M4 and M5 baselines. No `src` change. | `tests/balance/metrics.ts`, `tests/balance/knowledge.test.ts` | Numbers match D-049 within rounding; record M4, M5 baselines. |
| T2 | Data model: `HeardFact`, `Memory.heard`, experiences, config block (`enabled` false until T5), `heard.ts` functions, save schema 2 with upgrade. Take a golden hash of a seed run first. | `memory/memory.ts`, `memory/heard.ts`, `engine/config.ts`, `engine/types.ts`, `app/saveGame.ts`, `src/ui/HumanInspector.tsx` (new experience cases, for the type check), tests | Unit tests; golden hash unchanged; save tests. |
| T3 | Telling: candidates, choice, storing, affinity bonus, `human.shared_knowledge`. | `social/knowledge.ts`, `social/conversation.ts`, `engine/types.ts`, tests | Social tests; determinism test. |
| T4 | Confirmation and forgetting in the memory phase, `human.confirmed_knowledge`. | `engine/systems/memory.ts`, `memory/heard.ts`, tests | Unit and tick tests. |
| T5 | Explore lure; set `enabled` true. | `ai/explore.ts`, `ai/targets.ts`, `engine/config.ts`, tests | Exploration tests; knowledge-boundary test still passes. |
| T6 | UI: selector, Inspector "ได้ยินมา", Event Log texts. | `selectors.ts`, `ui/HumanInspector.tsx`, `ui/EventLog.tsx`, `ui/labels.ts` | Build; manual check in the browser (owner). |
| T7 | Balance run M1 to M7, tune defaults, docs: ARCHITECTURE 4.4, 4.7, 4.8, MODULES, TESTING; decision log entry after owner approval. | `engine/config.ts`, `docs/...` | All metrics pass; report numbers. |

Approval levels (AGENTS.md): T2 to T5 are YELLOW (data model and new systems). The whole theme touches several systems, so the design itself is RED-level and needs explicit approval of this document.

## 15. Open questions for the owner

| # | Question | Recommendation |
|---|---|---|
| Q1 | Tell facts only in completed conversations, or also in interrupted ones that ran most of the way? | Completed only (`minConversationFraction` 1). |
| Q2 | May humans pass on hearsay (second-hand, "A heard from B that...")? | Not now. It speeds up map learning and needs chain provenance. Revisit after T7. |
| Q3 | Should hearsay about food carry the amount, and may it update the listener's belief about a bush it already knows? | No. First-hand memory is never changed by hearsay. |
| Q4 | Should finding a told place raise affinity toward the teller (gratitude)? It breaks "affinity changes only by conversation". | Not in this version; the +1 at conversation is enough. |
| Q5 | Upgrade old saves (schema 1 to 2) instead of dropping them? This amends D-050. | Yes, upgrade. |
| Q6 | Accept the metric bands M3 to M7 in section 11.1? | Yes, as a first gate; adjust after T1 measures M4 and M5. |
| Q7 | Should the speaker avoid repeating a fact to the same partner (needs a small "told" record per partner, more save data)? | Not now; the weighted random choice plus listener-side duplicate check is enough. |
| Q8 | Show heard places on the map (Phaser marker)? | Not in this theme. |
