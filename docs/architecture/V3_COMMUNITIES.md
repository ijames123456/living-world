# V3 theme A: Communities (`v3.0`)

Status: **Design approved by the owner (D-104). Implemented so far: steps 1, 2, 4, 5 (data), 6 (group life), 7 (relaying), 8 (settling) 9 (view) and 10 (gate): communities are on in New Game worlds (D-115), off in the default config and older saves; each step of section 13 still follows its approval level.** Scope source: `docs/specifications/V3_SPEC.md` section 3. Risk level: RED (new core system, amends confirmed decisions).

Markers: **[verified]** = read in code at `7e5eea7`. **[measured]** = throwaway script outside the repo on the same commit (section 10). **[unverified]** = estimate or assumption.

## 1. Objective and owner decisions

Humans form groups by their own choice, live nearer each other and pool what they know. A group can grow, split or end, and it may never form at all.

Owner decisions of 2026-12-23, to be recorded as D-103:

| # | Decision | Effect here |
|---|---|---|
| A1 | A group exists only as beliefs in each member's `Memory`. The simulation reads no global group record; the UI may derive a view. | Sections 3, 8 |
| A2 | A human belongs to at most one group. | One optional field, not a list |
| A3 | Second-hand passing of facts, only inside a group, at most 1 hop, with lower confidence. Amends D-053 and D-056. | Section 6 |
| A4 | The design must work with 50 humans. Amends D-081 when the cap changes. | Sections 10, 11 |

Out of scope: leaders, roles, rules, ownership (theme C), traditions (theme B), conflict, territory, groups made by Creator command, a preference for talking to members.

## 2. What the code gives us

`V3_SPEC.md` section 1 is partly stale. Current facts:

- `SAVE_SCHEMA` is 22, not 6 [verified: `app/saveSchema.ts:9`].
- Births, deaths, wolves, shelter owners, Creator commands and trait drift are on in New Game [verified: `app/newGameOptions.ts`, `toSimConfig`].
- `Shelter` has `builderId`, `level` and `guestIds`. At most 5 shelters with 3 beds each, 1 bed in every shelter kept for family [verified: `engine/featureConfigs.ts`, `NEW_GAME_SHELTER_ACCESS`; `world/shelterAccess.ts`].
- `maxPopulation` is 30. Only births and `add_human` read it; founders do not [verified: `human/birth.ts:262`, `engine/commands.ts:290`].
- Affinity also changes through food sharing (D-069), not only conversation [verified: `memory/memory.ts`, `HumanMemory`].
- A completed conversation already lets one side answer a request from its own memory (`answerShelterRequest`) [verified: `social/conversation.ts`, `endConversation`]. Groups use the same point.
- An optional config block whose presence is the switch is the house pattern (`traitDrift`, `wolves`, `shelterAccess`) [verified: `engine/simConfigTypes.ts`].

## 3. State

```ts
// memory/groupBelief.ts
export interface GroupBelief {
  /** A name passed on by word of mouth: `<initiator id>:<tick>` of the founding. */
  id: string
  /** Tick this human founded (a split too) or joined. */
  sinceTick: number
  /** The initiator's tile at the founding (a split too): the place members settle around. */
  home: TilePos
  /** Who this human believes belongs, itself left out. */
  members: Record<string, { tick: number; fromId?: string }>
}

// Memory:    group?: GroupBelief       absent = in no group
// HeardFact: sourceId?: string         present = second-hand; the human who saw the place
```

- `members[x].tick` is when the membership was last confirmed by talking with x. `fromId` is set when another member said so; such an entry is not passed on (1 hop, as for facts).
- The id is derived, so it uses neither `world.nextId` nor a registry. The initiator can take part in only one conversation per tick, so two foundings cannot share an id [tested in step 6: `tests/simulation/communities.test.ts`].
- Beliefs may disagree. A human that left still counts as a member for those who have not heard. This is intended.
- The dead stay in the list until the entry lapses, because nobody is told of a death (V2_POPULATION_GENERATIONS Q10).

Config, absent = off, never in `DEFAULT_CONFIG`:

```ts
communities?: {
  joinAffinity: 15        // same value as `birthAffinity`
  joinFamiliarity: 20     // four full conversations
  sociabilitySpread: 10   // threshold = joinAffinity + (0.5 - sociability) * spread
  comfortBase: 4          // comfortable group size = base + perSociability * sociability
  comfortPerSociability: 8
  leaveBelow: 5           // mean affinity to known members under this = no longer at home
  reviewEveryTicks: 1440
  forgetMemberTicks: 7200 // 5 days without seeing or hearing of a member
  settle: false           // section 5, off by default (D-112)
  relayFactor: 0.8        // section 6; 0 <= value < 1; 0 = no second-hand passing
}
```

`validateConfig` rejects bad values, including a `relayFactor` outside 0 <= value < 1. Enabled `social.knowledge` is needed for section 6 only.

## 4. Decisions: found, join, split, leave, end

**Who decides.** `ai/groupChoice.ts` holds pure functions. Their input is `GroupInput = Pick<DecisionInput, 'self' | 'memory' | 'config' | 'tick'>`, plus what the other side says aloud (its group id, home and member list). They never receive `WorldState` (D-016). The engine applies a change only when each human concerned chose it.

**When.** (a) At the end of a completed conversation, in the action phase, after affinity is updated. (b) Once every `reviewEveryTicks` after `sinceTick`, in a new `communitySystem` that runs directly after `memorySystem`.

Two terms, both read from the human's own memory:

- **Wants x:** affinity to x at or above its personal threshold, and familiarity at or above `joinFamiliarity`.
- **Open:** in no group, or its group feels too big (believed size over its comfortable size), or cold (mean affinity to the members it has talked with under `leaveBelow`; a group with no such member is not cold).

| Situation after a conversation (both want each other) | Result | Event |
|---|---|---|
| Both open, not in the same group | They found a new group; each first leaves any old one | `human.founded_group` |
| Both open, in the same group | They break away together: this is a **split** | `human.split_group` |
| One open; the other settled in a different group that is still under the settled member's comfortable size, by that member's belief | The open one joins that group, first leaving any old one | `human.joined_group` |
| Anything else | No change | none |

- **Same group:** the two refresh each other's entry and exchange the entries confirmed first-hand (no `fromId`). A listener ignores a claim that is older than its own last interaction with that person, so someone it knows has left does not come back.
- **Different or no group:** each drops the other from its own list. Learning that someone left needs no announcement.
- **Leave (daily review):** entries lapse when the member was neither seen nor confirmed for `forgetMemberTicks`. The human leaves when no entry remains (`lost`) or the group feels cold (`cold`). It cannot see that a member died.
- **Follow a split:** no special rule. Others stay, or join later through a conversation.
- **End:** a group ends when no living human holds its id. No inhabitant is told, and the simulation records nothing. A group exists while at least one living human holds its id, so it can have one holder until that human leaves as `lost`.
- **Children** are born without a group and join by talking, like anyone else.

No step is forced, and no count, age or size triggers a group. Worlds with no group, or with groups that die out, are valid results (D-002, Y5).

## 5. Settling near members

Off by default (D-112): members' homes already nearly coincide without it. Preliminary runs (10 founders, 10 days, seeds 1 to 3) [measured]: homes of two members were 1.9 to 3.9 tiles apart under the old rules and 0 with settling, while the members themselves were on average 29 to 71 tiles apart. Member distance, settling on against off, was 0.84x, 1.42x and 2.10x. In seed 2 no known shelter lay within the radius, so the group home was a bare tile far from where members rest. Too few seeds to judge; step 10 measures C5.

No new activity. With `settle` on, the group's `home` replaces the anchor that existing decisions use, once that tile is in the human's own memory:

1. `homeShelter` and `homeArea` pick the known shelter nearest to the group home, if it lies within `ai.roamRadius` (15) of it. Otherwise the group home tile is home. Explore range and the lonely walk home follow from that.
2. `buildAnchors` uses the group home before the birthplace.

A newcomer that never saw the place keeps its old home, so nobody is sent somewhere unknown. Resting still uses the nearest usable shelter, and shelter ownership is unchanged: membership gives no right to a bed (theme C).

Limit: at most 5 shelters exist, so groups will mostly share an area, not a village of their own.

Files: `memory/memory.ts` (home functions), `ai/buildTargets.ts`, `ai/utility.ts` and `ai/explore.ts` through the home functions.

## 6. Collective knowledge

There is no shared store. In a conversation between two humans who hold the same group id at its start, each side tells its usual first-hand fact (unchanged), and then may relay one heard fact:

- **Choice:** the speaker's heard fact with the most effective confidence, ties by key, that has no `sourceId` and did not come from the listener. No random draw.
- **Silence:** a speaker that held back its own fact this time (generosity, D-064) relays nothing.
- **Confidence:** `min(speaker's effective confidence now, confidenceFor(listener's affinity)) * relayFactor`. It is always lower than the speaker's.
- **Provenance:** `fromId` = who told it, `sourceId` = who saw it, `seenTick` kept. A fact with `sourceId` is never told again: 1 hop.
- **Storage:** `storeHeard` and `heardCapacity` (8), with one new rule. Today it picks by confidence alone [verified: `memory/heard.ts`], and a second-hand fact (up to 0.76) could beat a weak direct one. So source ranks before confidence: for the same key a directly told fact always replaces a second-hand one and is never replaced by one; when full, second-hand facts are evicted first. Within the same source rank the current rules apply.
- **Affinity:** no `affinityPerNewFact` for relayed facts, so relaying does not feed group warmth. This also amends the affinity rule of D-053 (D-105).

Effect on decisions is the existing one: hearsay only lures Explore while no source of that need is known. The original teller need not be a member (question Q5).

Expected size: small. Heard facts disappear once seen, and an observer run found only 4 to 90 chances to relay per 60-day world [measured].

## 7. Events

| Event | Actors | Data |
|---|---|---|
| `human.founded_group` | initiator, partner | `groupId` |
| `human.joined_group` | newcomer, member | `groupId` |
| `human.split_group` | initiator, partner | `groupId`, `fromGroupId` |
| `human.left_group` | human | `groupId`, `reason: 'lost' \| 'cold' \| 'moved'` |

`human.shared_knowledge` and `human.confirmed_knowledge` get an optional `secondHand: true`.

There is no group-ended event: finding the end would need a read of every memory, too close to the global record that A1 excludes. The UI derives which groups still exist (D-105). `moved` is used when a human leaves to join or found another group. A split reports only `human.split_group`, without leave events.

Rough rate: 18 to 40 foundings, joins and splits (leave events not counted) per 60 days in a six-founder world [measured], so the Event Log is not flooded.

Every new event type needs a sentence in `th.ts` and `en.ts`, or the type check fails [verified: `EventSentences` in `i18n/messages.ts`]. Thai text goes through `thai-reviewer` and the owner first.

## 8. UI group view

- `simulation/communityView.ts`, read-only like `worldStatus.ts`: `summarizeGroups(world)` groups living humans by `memory.group.id`. For each group: members, founding day, home, and how many beliefs disagree. A test fails if any other file under `src/simulation/` imports it (A1).
- **World Status:** a list of groups by size, plus the number of humans in none. A click on a group moves the camera to its home, like a shelter (D-094).
- **Human Inspector, Relationships tab:** the group, since when, and whom *this human* believes to be members. This shows the belief, not the truth.
- **Knowledge tab:** a second-hand fact names both the teller and the one who saw it.
- **Group label:** derived from the founder's name, which `population.records` keeps after death. No stored name.
- Map colouring by group is left out of `v3.0`.

## 9. Determinism, switch and saves

- **Random streams:** none is needed; every choice is a threshold with fixed tie-breaks. If tuning later needs noise, it uses its own state seeded with `deriveSeed(seed, 'communities')`, never `world.rng`.
- **Order:** humans in id order, member and fact keys sorted with `compareStrings`.
- **Off:** no new key, no draw, `communitySystem` returns at once. All golden hashes and `BALANCE_OUT` stay identical (Y4).
- **On:** the world differs from the same seed with it off, by design. Turning it on in New Game retakes only the current New Game hash (`v23RunHash`); a copy of the config without `communities` keeps today's hash.
- **Saves:** `SAVE_SCHEMA` 22 to 23, claimed by theme A; theme D takes a later one. The upgrade from 22 is a step that changes nothing: no `communities` block means off, and it stays off. Load check `hasCommunities`: off requires no `memory.group` and no `sourceId`; on requires valid shapes. One-way, as every bump.
- **Old saves and the cap:** a saved world keeps its own `population.maxPopulation` of 30, because the block is not in `DEFAULT_CONFIG` [verified: `app/restoreWorld.ts`, `mergeConfig`].
- **Replay:** no new command. Beliefs depend only on ticks and conversations.

**Theme D (day and night):** sleeping humans talk less, so groups form more slowly and need measuring again when both are on. All timers here count from `sinceTick`, so a start time other than tick 0 is safe. The two themes touch different parts of `tick()`.

## 10. Measurements at 30 and 50 humans

Throwaway scripts, New Game `normal`, not a quiet machine. Treat times as this machine's values, and ratios as more reliable than absolutes.

**Today's code**, seeds 1 to 3, ticks 3 000 to 6 000, all founders alive [measured]:

| Humans | Mean tick | p99 tick | Save (encoded JSON) |
|---|---|---|---|
| 30 | 11.8 to 14.4 ms | 24.2 to 28.7 ms | 1.35 to 1.46 MB |
| 50 | 20.0 to 26.9 ms | 41.3 to 59.1 ms | 2.09 to 2.21 MB |

- 50 humans cost about twice as much as 30. The decision system takes 94% of the time, path search over the known map 42%, frontier scoring 30%.
- **Cause:** 97% of the full decisions are explore re-plans (39 628 of 40 753 in 2 500 ticks). A trip ends as soon as its target is *seen*, so an explorer plans again every few ticks [verified: `ai/explorePlan.ts`, `stillExploring`].
- **Prototype, explorers finish their trip:** seeds 1 and 2 with 50 humans, both versions alternating in one process. Mean at 0.41 and 0.46 of today, p99 at 0.50 and 0.58. Explored share, conversations, critical needs and deaths were similar over 3 200 ticks. It changes behaviour, so it needs its own balance gate.
- One later window of the prototype (seed 1, 50 humans, ticks 12 000 to 14 400, run alone) had mean 8.8 ms and p99 22.0 ms [measured, no baseline for that window]. Applying the ratios to today's early window gives a p99 of about 21 to 34 ms [unverified extrapolation]. The gate is within reach but not proven; work on the search itself may still be needed.
- **Save size:** 2.32 MB at tick 14 400 with 50 humans (prototype) [measured]. A group belief is under 1 KB per human [unverified estimate], against about 43 KB per human today. Well inside the limit.

**Group rules as an observer** (rules of section 4 run beside unchanged worlds, without settling or relaying) [measured]:

| World | Seeds | Result |
|---|---|---|
| 6 founders, 60 days | 1, 3, 4, 5 | First group by day 5. Two to four groups at day 30, largest 4 to 5. Foundings 4 to 6, joins 12 to 28, splits 0 to 2, endings 2 to 4 |
| 30 founders, 20 days | 1, 2 | First group between days 5 and 10; 8 to 9 groups of 1 to 4 |
| 50 founders, 15 days | 1, 2, 3 | First group between days 1 and 10; 6 to 10 groups, mostly 2 or 3, largest 8 |

- The observer also counted chances to relay: 4 to 90 per 60-day world.
- No group swallowed the population, so no hard size cap is needed.
- Between 55% and 97% of believed memberships were true at day 30.
- Splits and cold leaving are rare. They are possible, not guaranteed; the design does not tune for a quota.
- With 50 founders people talk to many different others, so ties grow slowly and groups stay small at first.
- Population after 60 days from 6 founders was 0, 5, 27 and 28. **Births alone rarely reach 50**, so a cap of 50 matters mainly together with a higher `humanCount`.
- In the runs with 50 founders nobody died within 15 days. Longer survival at 50 is not measured; the food balance was tuned for up to 30.

## 11. Population cap 50

The cap changes only after the performance gate. Proposed gate, new code, quiet machine, seeds 1 to 5:

| Humans | Mean tick | p99 tick | Save |
|---|---|---|---|
| 30 | <= 10 ms | <= 25 ms (M8, open since D-087) | <= 3 MB |
| 50 | <= 15 ms | <= 35 ms, aim for 25 | <= 5 MB |

The 50-human row interpolates the approved 30 and 60 human targets of V2_POPULATION_GENERATIONS section 9. If it fails, the cap stays 30 and theme A still ships: it does not depend on 50.

When it passes:

- Add `NEW_GAME_POPULATION = { ...POPULATION_CONFIG, maxPopulation: 50 }`, like `NEW_GAME_SHELTER_ACCESS`. `POPULATION_CONFIG` keeps 30. `v22Config` pins 30, so its hashes do not move.
- **New Game `humanCount` maximum: recommend 50**, in the same step, with the default staying 6. A maximum of 30 would leave most worlds unable to reach 50. With 50 founders no child is born until someone dies, which is already so today at 30 of 30. The owner decides (Q2).
- `maxShelters` stays 5 (15 beds) unless the 50-human balance run fails on outdoor rest or wolf bites (Q3).

## 12. Acceptance

40 paired seeds (200 to 239, not used so far) x 43 200 ticks, communities off against on, `normal` and `hard`. Fixed before measuring; rules as D-099. `normal` must pass every row. `hard` must pass C1, C7 and C8; its C2 to C5 are reported only. C6 is reported only on both (D-114). C9 and C10 run on `normal` only, C11 once.

| # | Metric | Pass |
|---|---|---|
| C1 | Feature off: golden hashes and `BALANCE_OUT` | Identical |
| C2 | Seeds with a group of 3 or more at day 30 | >= 75% |
| C3 | Largest group as a share of the living at day 30, median of the seeds with at least 12 living (their number is reported) | <= 60% |
| C4 | Believed memberships that are true, daily samples pooled (pooled value not measured yet) | >= 60% |
| C5 | Distance between members, `settle` on against off (a third arm) | <= 0.9x |
| C6 | Second-hand facts confirmed / told (raw counts also reported) | Reported only (D-114); was >= 5% |
| C7 | Hunger and thirst deaths | Fails only if higher and one-sided paired permutation p < 0.05 |
| C8 | Births, alive at end, conversations | Each >= 90% of off; 0.85 to 0.95 extends once to 80 seeds (adds 240 to 279) |
| C9 | Cost at 50 humans | Community code p99 <= 0.25 ms per tick; save +5% at most; gate of section 11 still met if the cap was raised |
| C10 | 50 founders against 30 founders, communities on, the same 10 seeds x 28 800 ticks (the harness builds the config, so no cap change is needed) | With 50: at least 3 groups at day 20 in 8 seeds; hunger and thirst deaths per human-day not above the 30-founder arm |
| C11 | Owner's manual check | Groups, events, Inspector and texts read well |

Splits, endings, leaving reasons and worlds without a group are reported, never required.

## 13. Implementation steps

One PR each, own branch and worktree. Every step ends green on type check, lint, tests and build.

| Step | Work | Level | Tests |
|---|---|---|---|
| 1. Measure | Repeatable tick-time and save harness for 30 and 50 humans under `tests/balance/` | GREEN | Harness proves the same world as `tick()` |
| 2. Speed, same behaviour | Search and frontier work with identical results; paired timing | YELLOW | All golden hashes and `BALANCE_OUT` unchanged |
| 3. Speed, explore trips | Optional `ai.finishExploreTrips`, absent = off; balance gate; then on in New Game. Closed as not needed (D-114) | RED | Off identical; same seed same world; survival and explored share against off |
| 4. Cap 50 | Section 11, only if its gate passes; `humanCount` as the owner decides | RED (amends D-081) | Old saves keep 30; births stop at 50; dialog range |
| 5. Data | Types, config, validation, save schema, load check | YELLOW | Old, new and malformed saves; off identical |
| 6. Group life | `ai/groupChoice.ts`, `social/groups.ts`, `communitySystem`, events and their sentences | RED | Each row of section 4; leave, lapse, end; death and removal of a member; disagreement; same seed; save and reload mid-run; replay |
| 7. Relay | `social/relay.ts`, `sourceId` | RED (amends D-053, D-056) | 1 hop only; members only; confidence lower; replacement rule; `world.rng` untouched by relaying |
| 8. Settling | Home functions and build anchor | RED | Unknown home ignored; off identical; anchor choice |
| 9. View | `communityView.ts`, World Status, Inspector | YELLOW, Thai text approval | View never changes the world; no simulation import |
| 10. Gate and on | Section 12; then New Game on, hash retaken, docs, README; tag on the owner's word | RED | Section 12 |

There are two tracks that can run in parallel. Speed: 1, 2, 3, 4 in order, and step 4 only when the section 11 gate passes. Feature: 5, then 6, then 7, 8 and 9, which each need 6. Both tracks must be finished or closed before step 10. Without cap 50, C9 and C10 still run, since founders ignore the cap. `social/conversation.ts` (386 lines) and `engine/commands.ts` (387) are near the 400-line limit, so new code goes in new files.

## 14. Risks

| Risk | Handling |
|---|---|
| Tick cost at 50 misses the gate | Steps 1 to 4 come apart from the feature; cap stays 30 |
| Settling pulls people away from water or crowds one area | Place must be in memory; `settle` can be off alone; C7 and C8 |
| Six founders form one friend group, so groups say little | C3; comfortable size varies with sociability |
| Relay has almost no visible effect | Stated openly; count reported in C6 (measured 1.0% in the pilot, D-114) |
| Two halves that lost touch keep the same id | Accepted: they are the same group in name. Entries lapse, and the view shows disagreement |
| Too few beds for 50 humans | Measured in C10; Q3 |
| Trait drift changes sociability and so thresholds | Runs use drift on, as New Game does |
| Themes B and C may need group rules or roles | They can add fields to `GroupBelief`. A trait all members must agree on would need a new decision, since A1 allows disagreement |

## 15. Owner answers (D-104, D-105)

| # | Question | Answer and reason |
|---|---|---|
| Q1 | Speed gate for 50 humans: p99 <= 35 ms, or a strict 25 ms? | 35 ms, aiming for 25. It follows the targets already approved for 30 and 60. |
| Q2 | New Game `humanCount` maximum when the cap becomes 50? | 50, default stays 6. Births alone rarely reach 50. |
| Q3 | Raise `maxShelters` (5) for 50 humans? | Keep 5; decide from the C10 numbers. |
| Q4 | Allow the explore change (step 3), which alters behaviour in new worlds? | Yes, behind a flag and its own gate. It is the largest saving found. |
| Q5 | May a member relay a fact first heard from a non-member? | Yes. The telling happens inside the group, which is how a group learns from outside. |
| Q6 | Are children born without a group? | Yes. They choose, like everyone else. |
| Q7 | Is `group.ended` as a Creator-only event compatible with A1? | Dropped after review (D-105): the UI derives it. |
| Q8 | Approve the values of sections 3 and 12 as starting points? | Yes. Changes after measuring come back to you. |

## 16. Verification of this document

Docs only: no file under `src/` or `tests/` changed, and no type check, lint, test or build was run for it. Not verified: balance with groups on, settling, relay effect, 50 humans beyond 15 days, and browser frame time at 50.
