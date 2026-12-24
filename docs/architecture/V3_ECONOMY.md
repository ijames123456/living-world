# V3 theme C: Economy and institutions (`v3.1`)

Status: **Draft. Owner questions Q1 to Q21 are answered (2026-12-24, section 17). Ownership and its inheritance were added by those answers. Nothing is implemented, and every step of section 13 still needs its own approval.** Scope source: `docs/specifications/V3_SPEC.md` section 4 (proposed). Risk level: RED (new core behaviour, amends confirmed decisions, lifts part of a V1 exclusion).

Markers: **[verified]** = read in code or in the named document at `bbd14b1`. **[measured]** = throwaway observer or prototype outside the repo, on a copy of the same commit (section 11). **[unverified]** = estimate or assumption.

## 1. Objective and the main finding

Humans pass goods to each other, groups hold rules that members may follow or break, places have owners that others may respect or not, and roles appear from what people do.

The three mechanisms of V3_SPEC section 4 were checked against today's worlds before anything was designed. The evidence does not support all three equally:

| Mechanism | Evidence today [measured] | Proposal |
|---|---|---|
| Gift and a food-sharing rule | A gift happens 3.5 times (`normal`) and 8.0 times (`hard`) per 100 human-days. A rule raises gifts between members 4 to 6 times | **Stage 1**, build |
| Ownership of shelters and food bushes (owner decision, Q2) | Where claims are respected, outsiders who know of them make 2 to 3% of all uses of bushes and shelters; where the same claims are ignored, 14 to 32%. No extra starvation was seen; births and wolf bites are too noisy to clear it yet | **Stage 1b**, build (section 5a) |
| Inheritance by kin (owner decision, Q16) | Happens in every world within 60 days, about 13 places per world. It keeps shelters in the family (0% to 45%); for bushes it changes little, because kin take them over by use anyway | **Stage 1b**, build as its own step |
| Roles | Hunting is unevenly spread: 3.9 times the variation that chance gives. Building is not: almost every builder built one shelter. Gathering takes 0.9% (`normal`) and 1.5% (`hard`) of a median human's time | **Stage 2**, as a view of behaviour only; can be dropped without touching stage 1 |
| Barter | Nobody lacks wood. Humans chop for 0.04% of their time, and someone carrying wood is in view in 5% (`normal`) and 9% (`hard`) of that time: at most 0.3 possible trades per 100 human-days | **Not in `v3.1`**. Return only when a demand test passes (section 6) |

So the working order "gift and rule first, barter and roles later" holds for the first part, and is changed for the rest: ownership follows the rule, because the rule decides who may use what; roles come before barter; and barter has no date.

**What stage 1 can and cannot promise.** The prototype changes who feeds whom, clearly and often enough to see. It does not show that humans eat better overall, live longer or have more children. Food is plentiful: humans carry two or more food units 80% (`normal`) and 63% (`hard`) of the time.

Out of scope: money, prices, markets, debt, leaders, punishment, laws enforced by the engine, taking goods out of someone's hands, ownership of land, trees or water, group property, new goods, Creator commands for any of this, conflict between groups.

## 2. What the code gives us

`V3_SPEC.md` section 1 is stale. Current facts:

- All T-031 work is in `main`: three extra traits, food sharing (D-069), deer and hunting (D-071) [verified: `social/sharing.ts`, `world/hunting.ts`]. Food sharing is on in New Game and off in `DEFAULT_CONFIG` [verified: `app/newGameOptions.ts`, `engine/defaultConfig.ts`].
- `SAVE_SCHEMA` is 24, not 6 [verified: `app/saveSchema.ts`].
- **Sharing today:** a human with at least 2 food walks to one in view whose hunger is under 40 and who carries none, and gives 1. Same pair again after 240 ticks. Affinity +8 for the receiver, +3 for the giver. No group is involved [verified: `ai/share.ts`, `social/sharing.ts`].
- Others can already see that a human is hungry and empty-handed (`SeenHuman.hungry`). They cannot see how much food or wood anyone carries [verified: `perception/perceive.ts`].
- **Wood** has one use, building, and world caps make it rare: at most 5 shelters, 3 wood each [verified: `engine/defaultConfig.ts`]. Meat and berries are the same food (D-082).
- **Ownership:** V3_SPEC says nothing has an owner. Shelters now have `builderId`, guests and one bed kept for family (D-083 to D-085) [verified: `engine/types.ts`, `featureConfigs.ts`]. Goods in an inventory can only leave it by the carrier's own action, which is possession in practice. **The shelter rule of today is enforced by the engine**: a stranger is turned away at the door once two of the three beds are taken, whatever anyone believes [verified: `world/shelterAccess.ts`, `engine/systems/restWork.ts`]. That does not fit the owner's answer to Q2 (section 5a, Q13).
- **Groups:** `Memory.group` holds id, `sinceTick`, home and believed members. No rule, no role (D-103, D-104) [verified: `memory/groupBelief.ts`].
- A request that another human answers from its own memory exists: `askShelterId` and `answerShelterRequest`. With the New Game rules nobody is barred, so it is never used there (D-085) [verified: `ai/askShelter.ts`, `social/shelterRequest.ts`].
- `human.shared_food` raises the `generosity` of both sides (trait drift, D-091) [verified: `human/traitDrift.ts`]. More gifts feed back into more giving.

## 3. Weak points of theme A, and the answer here

| Weak point | Answer |
|---|---|
| **1. Relaying had almost no effect** (0 of 133 confirmed on `normal`; its row was made report-only, D-114) | Cause: it depended on a rare chain (heard, still unseen, then visited). A gift acts at once, on the spot. The required rows E2 to E5 (section 12) are written before any gate run, the prototype met all four on pilot seeds, and a failing row stops the theme instead of being downgraded: turning it into a reported row needs a new owner decision **before** a second, unused seed range |
| **2. `communities.settle` is off** | Turned off on preliminary runs: homes of members already nearly coincide, and member distance got worse in two of three seeds (D-112). The later gate measured 0.84x, better than its limit of 0.9x (PROGRESS, 2026-12-24), but the default was not changed. **Theme C does not depend on it:** every number here was measured with it off. More members in view should mean more gifts, but that is [unverified]. If the owner ever turns it on, theme C's gate has to run again |
| **3. Groups change neither births nor survival** | Stage 1 makes a group matter for **who gives you food**: 29% of members' food gaps end with a gift, against 7 to 9% today, while people outside groups see no change. It does not make groups matter for births or survival, and the design does not claim it. Births and survival are guarded against harm (E7, E8), not required to rise. Q6 asks the owner whether that is enough |
| **4. Tick time at 50 humans is near 15 ms** | A budget for theme C code alone, plus a limit on extra full decisions (section 10). No draw on the whole-tick margin is assumed |

One more weak point, found here: **friendship alone does nearly the same as the rule.** An arm where humans treat anyone they like (affinity 15 or more) as covered, with no group at all, gave members about as much: 7.2 against 7.5 gifts per 100 member-days on `normal`, 16.7 against 18.1 on `hard`. What the rule adds is direction: the share of gifts that stay inside a group is 58% against 52% (`normal`) and 69% against 44% (`hard`) [measured, 10 seeds]. The gate therefore runs this arm as a control and reports it.

## 4. State

```ts
// memory/groupBelief.ts, inside GroupBelief
/** This human believes that members feed each other. Absent = it holds no such rule. */
shareRule?: {
  sinceTick: number
  /** Who told it; absent when it began with its own gift or founding. */
  fromId?: string
  /** Requests refused by members in a row; a gift between members sets it to 0. */
  refusals: number
}

// memory/memory.ts, inside HumanMemory
/** The last time this human asked the other for food. */
askedFoodTick?: number
```

- **The rule is a belief of one human**, stored with its belief about the group. Two members may disagree on whether it exists. There is no group-level record, as D-103 requires, and leaving a group loses the rule with it.
- One named rule, not a general rule language. A second rule would be a second optional field. A generic `rules[]` with interpreted conditions is not needed by anything yet.
- `Activity.kind` gets `ask_food`. `SeenHuman` gets `needy`: carries no food and hunger under `needyBelow`. It is set only with the feature on.
- No price, value or debt is stored anywhere.

Ownership (section 5a) adds, inside `Memory`:

```ts
/** Who this human believes owns a place it knows, by place id. Absent id = nobody. */
owners?: Record<string, {
  ownerId: string     // may be the holder itself: "this is mine"
  sinceTick: number   // when the owner says it claimed the place; settles a dispute
  tick: number        // last confirmed: used by the owner, seen used by it, or told by it
  fromId?: string     // who said so; absent for its own claim
  inheritedFrom?: string // its own claim, taken over from this dead (or long unseen) owner
}>
/** How often it has gathered from a bush nobody is believed to own. */
visits?: Record<string, { count: number; tick: number }>

// memory/memory.ts, inside HumanMemory
/** When this human died, as far as the holder knows. Absent = believed alive, or never thought about. */
death?: { tick: number; fromId?: string } // no fromId: saw it happen
```

It is not kept in `Memory.places`, because every sighting writes that record anew [verified: `memory/memory.ts`, `observeFood`, `observeShelters`]. There is no owner field on a bush in the world, and `Shelter.builderId` stays what it is, a record of who built it.

Config, absent = off, never in `DEFAULT_CONFIG`:

```ts
exchange?: {
  needyBelow: 70          // a covered member with no food and hunger below this may be fed
  keepFood: 2             // the giver keeps this many when the other is needy but not yet hungry
  proposeGenerosity: 0.6  // a founder this generous proposes the rule
  adoptGenerosity: 0.4    // least generosity to adopt it at a founding or after a gift
  adoptTalk: 0.5          // generosity + affinity / 100 needed to adopt it from a member's word
  askBelow: 60            // a rule holder with no food and hunger below this may ask
  obeyAbove: 0.5          // least wish to give when asked (section 5); the prototype used 0.4
  outsiderPenalty: 0.3    // taken off that wish when the rule does not cover the asker
  refusalAffinity: 5      // affinity the asker loses towards one who refused
  dropAfterRefusals: 3    // refusals in a row after which the asker stops believing the rule
}
```

```ts
ownership?: {
  bushes: true            // each part can be off alone
  shelters: true
  claimVisits: 3          // gathering trips to a free bush before a human calls it its own
  maxBushes: 3            // most bushes one human claims at a time
  forgetTicks: 7200       // 5 days without confirmation, and the belief lapses
  respectAbove: 0.25      // least wish to respect a claim (section 5a)
  energyWeight: 0.5       // how much tiredness counts against respecting a shelter
  friendAffinity: 15      // an owner does not mind someone it likes this much
  mindedAffinity: 5       // affinity the owner loses towards one who knew and used it anyway
  inherit: true           // kin take over a dead owner's places; false: claims only fade
}
```

`validateConfig` rejects bad values. `exchange` requires `communities` and `social.sharing.enabled`; `ownership` requires `exchange` and `population`, and refuses to run together with `shelterAccess` when `shelters` is true (Q13).

## 5. Stage 1: gift, rule, asking

**Who decides.** `ai/shareRule.ts` holds pure functions over `DecisionInput` or a `Pick` of it, never `WorldState` (D-016). `social/shareRule.ts` applies the outcome. The engine checks physics only: is the other beside me, is there food in the hand. **No engine code reads the rule to force or forbid an action** (V3_SPEC Y6).

### How a rule begins, spreads and ends

| Moment | What each human decides for itself |
|---|---|
| Two humans found or split off a group | If one is generous enough to propose (`proposeGenerosity`), each side with at least `adoptGenerosity` adopts |
| A gift between two holders of the same group id | Each side without the rule adopts it at `adoptGenerosity` |
| A completed conversation in the same group, one side holding the rule | The other adopts when `generosity + affinity to the speaker / 100 >= adoptTalk` |
| Refused `dropAfterRefusals` times in a row by members | The asker stops believing in the rule |
| Leaving the group, for any reason | The rule goes with the belief |

No step is forced. Groups without the rule, or with members who disagree, are valid results (D-002, Y5). Unlike a fact (D-103, 1 hop), a rule may be told on by anyone who holds it: it is a conviction, not a sighting (Q8).

### Giving

Today's sharing stays as it is, for everyone. A rule holder also considers a **believed member** in view who is needy, when it carries more than `keepFood`. The score is today's (`SHARE_WEIGHT`, generosity, affinity, distance), so a stingy or busy holder may still do something else.

### Asking, following and breaking

A rule holder with no food and hunger under `askBelow` may walk to a believed member in view and ask (`ask_food`), at most once per 240 ticks for each member. The one asked answers from its own memory:

```text
wish = generosity + affinity to the asker / 200 - (its own rule covers the asker ? 0 : outsiderPenalty)
```

| Answer | When | Effect |
|---|---|---|
| Gives 1 food | Carries at least `sharing.minFood` and `wish >= obeyAbove` | As a gift today; `refusals` back to 0 |
| "I have none" | Carries less than that | Nothing, only the pause |
| Refuses | Has food, `wish < obeyAbove` | The asker likes it less, and counts a refusal |

- **Following** the rule is giving to a covered member. **Breaking** it is refusing one while holding the rule oneself. Nothing else follows from breaking: no punishment, no expulsion. A colder group can still make the asker leave through the existing review (`leaveBelow`).
- Lying about having food is out of scope.
- With the prototype's `obeyAbove` of 0.4 a refusal was almost unknown: 1 of 22 answers by someone with food on `normal`, 7 of 81 on `hard`. At 0.6, with fewer askers, it was 2 of 5 and 8 of 16 [measured]. A rule nobody ever breaks is hard to tell from physics, so the starting value is 0.5 [unverified] and E6 reports the share.
- On `hard`, 194 of 275 requests reached someone with nothing to give. That is wasted walking, and the first thing to cut if E8 or E9 fails. Without asking, gifts alone still raised the member rate 3.3 times (`normal`) and 4.2 times (`hard`) [measured], so asking can be dropped and the stage still works, but then no rule can be seen to be broken (Q5).
- A critical need still wins: the priority rules replace `ask_food` with gathering. That is deliberate in stage 1.

Files near the 400-line limit (`social/conversation.ts` 390, `engine/commands.ts` 387, `ai/utility.ts` 371, `i18n/en.ts` 362, `i18n/th.ts` 355) get at most a call each. New code goes in new files.

## 5a. Stage 1b: ownership of shelters and food bushes

Owner decision (Q2): shelters and food bushes can be owned. **Ownership is a belief in each human's memory. Others choose whether to respect it, and the owner then likes those who do not less. The engine never forbids a use** (Y6, D-016). Food and wood in the hand already belong to whoever carries them.

`ai/ownership.ts` holds the pure choices, `social/ownership.ts` applies what is said and seen.

### Getting, learning and losing

| Moment | What happens |
|---|---|
| Finishing a shelter | The builder believes it is its own |
| Third gathering trip to the same bush, with no other owner believed | It calls the bush its own, up to 3 bushes (Q14) |
| A completed conversation | Each side says which places are its own. The other keeps this only for places it already knows, so no location leaks. Hearsay about a third person's property is not passed on |
| Seeing the believed owner gather there | The belief is confirmed |
| The owner sees someone use its place | It speaks up, below |
| 5 days without confirmation | The belief lapses, the owner's own included. An unused claim dies. Kin who have not seen the owner for as long may take the place over instead |
| The owner dies | Whoever learns of it stops counting the claim. An heir may take the place over ("Inheritance", below). Without one the claim fades from every memory within 5 days and the place is free |
| The owner leaves or splits from its group | It keeps its places. Members it no longer counts lose their free use, each when it learns of it |
| A bush is empty | Still owned. Regrowth stays world physics |

**Disagreement is normal.** Someone may never have heard of a claim, or two humans may both call a bush theirs. If one of the two sees the other use it, they compare: the later claim yields, and both like each other a little less (2 points). This happened about once in two worlds [measured].

### Respecting or not

A human plans around a place it believes belongs to someone else, unless one of these holds:

1. **It counts as one of the owner's own:** it holds the sharing rule and believes the owner is a member of its group, or the two are kin (Q15). This is where a group gets a real benefit: its members' bushes and beds.
2. **It needs it:** hunger is critical (bush) or energy is critical (shelter), or a wolf bit it lately (shelter). Then ownership is not considered at all.
3. **It does not care enough:**

```text
wish = (generosity + caution) / 2 + affinity to the owner / 200 - urgency of the need x weight
respect when wish >= respectAbove
```

`urgency` is the existing `(1 - need / 100)^2`; `weight` is 1 for hunger and `energyWeight` for tiredness. An average human who neither likes nor dislikes the owner stops respecting a bush at hunger 50, long before it is in danger. Respect fades with need, so nobody starves in front of a full bush out of politeness.

Respecting means leaving the place out of `bushRoute` or `restPlan`. The human then takes the next best place, looks for another, builds its own shelter if every shelter it knows belongs to others (the existing rule for barred shelters), or sleeps outdoors.

### When the owner sees it

- The user is one of the owner's own, or the owner likes it (`friendAffinity`): nothing.
- The user did not know: the owner says so. The user now knows, and nobody is angry. The first time is innocent.
- The user knew: the owner likes it 5 points less. Nothing else follows.

An unseen use has no effect. That is deliberate: only what somebody perceives can matter.

### With the rest of the design

- **Sharing and asking (section 5)** do not change. The rule covers a member's food in the hand and its places alike. Owning a bush gives nobody a duty to feed others, beyond the rule. Asking to use a place is left out: the owner can only be asked while in view, and today's shelter request showed how rarely that works (D-084, D-085).
- **Home shelter:** `homeShelter` still picks the nearest known shelter, whoever owns it. A home is where one ranges from, not a right to a bed. `settle` stays off (Q12); if it is ever turned on, members would crowd round few shelters, and ownership must be measured again.
- **Five shelters per world:** at most 5 humans own one, and most never will. This is the main reason why respect must fade with tiredness.
- **Beds:** 3 humans per shelter stays physics (D-062). An owner can find its own shelter full.
- **Solid shelters and work tiles (D-080, D-082)** stay as they are.
- **Creator:** a bush placed by command has no owner. No new command.

### Inheritance

Owner decision (Q16): there is inheritance. **The engine transfers nothing, and no list of property exists.** A human who already knows a place, already believes the dead owned it, and counts itself the heir, starts to believe that the place is its own. Others hear it from the heir, exactly as they hear any other claim.

**How a death becomes known.** Today nobody learns of one (V2_POPULATION_GENERATIONS Q10, which this amends, Q19). Three ways, none of them an announcement:

| Way | What the human knows |
|---|---|
| It saw it | It had the dying human in view, as its last percepts say, or rested in the same shelter |
| It was told | In a completed conversation, by someone who **saw** it, within 5 days, about somebody it knows. One hop, like facts (D-103) |
| Silence | It has neither seen the owner nor had the claim confirmed for 5 days. It does not know of a death; it only stops waiting |

Knowing changes one thing only: the dead no longer count as an owner. No grief, no mood, no search for the body.

**Who is the heir (Q18).** Only kinship that exists in the life records is used. There is no spouse in the code, so the other parent of a shared child stands in for one.

1. Children, 2. the co-parent, 3. any other kin (`areKin`: parents, siblings and half-siblings, grandparents, grandchildren).

That someone is kin is family knowledge, as in D-083. Whether a closer heir is **alive** is not: each human judges it from its own memory, counting those it has seen within 5 days and does not believe dead. If it believes a closer heir is alive it leaves the place to them. It takes over later, by silence, if it has heard no newer claim.

| Case | What happens |
|---|---|
| No living kin, or none who knows the place and the claim | Nobody inherits. The claim fades and the place is free. An heir never learns a location by inheriting |
| Several heirs of the same rank | Each may believe it is the heir, until they talk. Then the closer rank wins, then the elder, then the smaller id. The loser drops its claim; it is kin, so it may go on using the place, and nobody is angry |
| The heir already calls 3 bushes its own | It takes no more (`maxBushes`), so another heir may, or the claim fades. Shelters have no limit |
| The heir is a child | No difference: children act like anyone else in the code, so there is no guardian. A newborn knows no places and therefore inherits none until it has learnt them |
| A stranger claimed the place after the death | An inherited claim keeps the `sinceTick` of the dead owner, so it is the older one, and the stranger yields when they meet |
| The owner was only away | It meets the heir and says the place is its own. At equal `sinceTick` the original claim beats an inherited one |
| The heir does not use the place for 5 days | Its claim lapses like any other. Inheriting is a start, not a lasting right |
| The dead owner had inherited the place itself | It passes on the same way, with the same `sinceTick` |
| Groups: the dead or the heir had left or split | No effect. Inheritance follows kin, not groups. Members of the dead owner's group lose their free use once the heir, whom they may not count as a member, tells them |
| Someone who knows of the death and is no heir | Sees a free place, and may claim a bush by use |

**Why it matters more for shelters.** A shelter gets an owner only when it is finished, no more than 5 are ever built, and none is ever removed [verified: `buildWork.ts`; nothing deletes from `structures`]. Without inheritance every shelter ends up ownerless for good once its builder dies. A bush can always be claimed again by use.

`Shelter.builderId` is not changed by any of this. With the kin bed of the engine gone (Q13), inheritance is what lets a family keep a shelter, as a belief that outsiders may ignore.

**How often it happens** [measured: seeds 1120 to 1129, 60 days, 6 founders, 10 worlds per cell]. The founders die of old age between about day 15 and day 30, and the first place was inherited between day 15 and day 33, so this is not rare in the way relaying was:

| | `normal` | `hard` |
|---|---|---|
| Deaths per world / of someone who owned a place and left kin | 16.9 / 12.2 | 14.5 / 9.9 |
| Of the shelters held at death: some kin alive / some kin who knew of the claim | 3.6 / 3.6 of 3.8 | 3.9 / 3.6 of 4.3 |
| The same for bushes | 18.4 / 15.8 of 19.5 | 17.9 / 16.3 of 19.2 |
| Places taken over by an heir, per world | 12.9 | 13.3 |
| Takings later used by the heir | 60% | 52% |
| Worlds with an inherited place that was used: by day 60 / taken before day 30 | 10 of 10 / 7 of 10 | 10 of 10 / 8 of 10 |
| How: silence / told / seen | 51% / 35% / 13% | 52% / 39% / 9% |
| Heir: child / co-parent / other kin | 67% / 12% / 20% | 60% / 8% / 32% |
| Takings where the owner was alive after all | 0 of 172 | 1 of 176 |

**What it changes**, against the same worlds without inheritance:

| Share of a dead owner's places, with kin alive, that kin call their own 10 days later | `normal` without, with | `hard` without, with |
|---|---|---|
| Shelters (17 to 35 per cell) | 0%, **45%** | 0%, **46%** |
| Bushes (118 to 145 per cell) | 42%, 47% | 32%, 44% |

- **For shelters it works. For bushes it adds little:** kin take the bushes over by use anyway, because they gather in the same area. The limit written down before the runs was +20 points for each; bushes failed it (+5 and +12). Inheritance of bushes is kept because the owner decided it and it costs nothing extra, but it should not be expected to be seen.
- **Harm:** none found. Births 0.97x and 1.08x, alive 0.97x and 1.16x, outdoor rest 1.04x and 1.04x, bites 1.03x for both presets together, deaths by hunger or thirst 0 against 0 and 4 against 5. Ten worlds each, so small effects would not be seen.

**A weakness of shelter ownership that these longer runs showed.** At day 60 only 0.8 (`normal`) and 0.2 (`hard`) of about 5 shelters still had an owner **with** inheritance, and 0.2 and 0.1 without. Humans often sleep elsewhere or outdoors, so owners and heirs miss the 5 days, the claim lapses, and by the present rule only finishing a shelter makes an owner. Ownership of shelters is therefore mostly a matter of the first month. A variant where a shelter that nobody is believed to own can be claimed like a bush, on the third rest there and at most one per human, ended with 3.2 and 2.6 owned shelters, against 0.8 and 0.4 on the same five seeds. It had more births on `normal` (191 against 180) and fewer on `hard` (56 against 86), over five worlds each, which decides nothing but has to be watched. This is Q20.

### What the prototype showed

Throwaway prototype on top of stage 1, seeds 1100 to 1109, 30 days, 6 founders, today's kin beds removed in "both" and "claims ignored" [measured]:

| | `normal`: stage 1, both, bushes only | `hard`: stage 1, both, bushes only |
|---|---|---|
| Deaths by hunger / thirst | 0/0, 0/0, 0/0 | 0/1, 0/1, 0/1 |
| Time with critical hunger | 0.01%, 0.01%, 0.01% | 0.26%, 0.10%, 0.07% |
| Time hungry and empty-handed | 0.33%, **0.43%**, 0.34% | 1.51%, 1.14%, 0.97% |
| Share of rest spent outdoors | 0.489, 0.510, 0.511 | 0.511, 0.509, 0.527 |
| Wolf bites | 38, 29, 40 | 33, **45**, 41 |
| Births | 112, **88**, 106 | 91, 121, 112 |

| How often it is respected ("both") | `normal` | `hard` |
|---|---|---|
| Trips where a bush was passed over / uses against a known claim | 340 / 64: respected 84% | 734 / 99: 88% |
| The same for shelters | 678 / 122: 85% | 450 / 125: 78% |
| Uses by outsiders who knew, as a share of all uses: bushes, shelters | 1.8%, 3.3% | 2.3%, 3.2% |
| The same when claims are known but nobody respects them | 18.1%, 32.1% | 13.7%, 32.4% |
| Owners who minded, per world | 3.2 | 2.4 |
| Owners among the living at day 30 | 3.9 of 8.7 | 5.9 of 11.9 |
| Beliefs about another's place that are true | 75% | 77% |

Passed-over places are counted per planned trip and uses per arrival, so the percentages of respect are somewhat high. The comparison with ignored claims does not have this flaw.

**Does it harm survival? The evidence does not say so, and does not rule it out.** No starvation was added, critical hunger did not rise, and outdoor rest moved by 4% at most with both parts on. Ten worlds are too few for the rest: births went down 21% on `normal` (paired p 0.14) and up 33% on `hard` (p 0.08), which cannot both be the effect of one rule, and removing kin beds alone, with no ownership, already moved births by 7 to 12%. Bites on `hard` rose by 26% per human-day and fell by 16% on `normal`; both presets together, 1.05x. The likeliest failure at the gate is births on `normal`.

Why bushes do little harm: about half of all gathering is at bushes nobody claims (51% on `normal`, 60% on `hard`), and critical hunger ends respect. This holds for the 6-founder worlds measured, with about 9 to 12 living. **With 30 to 50 humans the bushes may run out, and that is not measured.** O9 covers it.

If the harm limits fail, the choices are, in this order: (1) keep only the part that passed, since bushes and shelters switch separately; (2) raise `respectAbove`, so that need wins earlier; (3) at most one bush per human; (4) ship stage 1 without ownership. Each is a new owner decision and uses the unused seed range.

## 6. Barter: not now, and what would change that

A barter needs two humans in view of each other, each holding what the other lacks. Food for wood is the only pair that exists, and the wood side has no demand: humans chop for 0.04% (`normal`) and 0.03% (`hard`) of the time, about 3 trips per 100 human-days, and a carrier of wood is in view during 5% and 9% of it. That bounds trade at about 0.2 to 0.3 per 100 human-days, before asking whether the other side is short of food [measured]. This is the relaying problem again, and tuning cannot fix it.

Theme B does not change this: its design excludes new items and goods [verified: `V3_CULTURE.md` section 1 on `docs/v3b-design`]. A technology that lets humans carry more food would lower demand further.

**Does ownership create demand? Checked, and no** [measured, seeds 1100 to 1109]. Someone kept out of a bush goes to another bush; it does not go looking for a seller. Time spent chopping stayed at 0.03%. Counted as a full double match (one is chopping and has food to spare, the other in view carries wood, has no food and is getting hungry), there were 11 ticks in 2 657 human-days on `normal` with ownership, the same 11 as without, and none on `hard`: under 0.1 trades per 100 human-days. What ownership could one day make tradable is **access** (food for the use of a bed). That is a new kind of deal, not barter of goods, and is not proposed.

**Demand test, before any barter design:** an observer over 20 seeds finds at least 5 possible trades per 100 human-days on `normal`: two humans in view of each other, each with a surplus of what the other would use next. It becomes worth running after a new good, a tool, or a second use for wood exists.

If it is ever built: each side values goods from its own needs and plans (for example food by hunger, wood by a wish to build), the offer is spoken, and both must accept. No global price table (V3_SPEC section 4).

## 7. Stage 2: roles as a view

- **What:** World Status and the Inspector show what a human mostly does, such as "often hunts". The label is derived, never assigned, and nobody in the world reads it.
- **Data:** each human keeps a small tally, `Memory.practice?: Partial<Record<'hunt' | 'build' | 'give', number>>`, fading by 10% a day and counted when the act succeeds. Events are not stored in a world and experiences are capped at 20 [verified: `memory/memory.ts`, `experienceCapacity`], so a label cannot be derived without it. Expected size under 100 bytes per human [unverified].
- **Label:** `simulation/roleView.ts`, read-only like `communityView.ts`. It may compare a human with all the living, because only the Creator sees the result. A test fails if other simulation code imports it.
- **Candidates:** hunter, supported by today's data. Giver, possible once stage 1 runs [unverified]. Gatherer is left out: everyone gathers a little. Builder is left out: with 5 shelters per world, almost nobody builds repeatedly: someone built 2 or more in 3 of 10 worlds on `normal` and 4 of 10 on `hard` [measured].
- **Not a copy of the archetype.** `courage` already drives hunting, so a "hunter" may be the archetype under another name. The gate reports how often the two agree (R3).
- **Later, not here:** humans who believe "she hunts" and ask her first. That would be a role with an effect, and needs its own design.

## 8. Events and UI

| Event | Actors | Data |
|---|---|---|
| `human.shared_food` (exists) | giver, receiver | new optional `asked: true` |
| `human.refused_food` | refuser, asker | `brokeRule: boolean`, from the refuser's own belief |
| `human.adopted_rule` | human | `how: 'founding' \| 'gift' \| 'told'`, `groupId` |
| `human.dropped_rule` | human | `groupId` |
| `human.claimed_place` | human | `placeId`, for bushes only: a new shelter already has `structure.built` |
| `human.minded_use` | owner, user | `placeId` |
| `human.inherited_place` | heir | `placeId`, `fromId` (the dead owner), `how: 'saw' \| 'told' \| 'silence'` |

"I have none" makes no event: it would be the most common one and says little. Rates in the prototype, per world of 30 days: about 6 adoptions, and gifts rise from 10 to 20 (`normal`) and 21 to 33 (`hard`) [measured, 10 seeds], so the Event Log is not flooded. Ownership adds about 21 to 25 claims and 2 to 3 `human.minded_use` per world; claims are the most frequent new row and may be left out of the log if they crowd it. A use that no owner saw makes no event: it is counted by the gate, not shown.

Text, to be written in Thai and English. The Thai goes through `thai-reviewer` and the owner first; only the meaning is fixed here:

| Place | Meaning of the text |
|---|---|
| Event sentences | "X refused to give Y food"; "X now holds that the group shares food"; "X no longer believes the group shares food" |
| Event sentences, ownership | "X now calls a food bush its own"; "X minded that Y used its bush", and the same for a shelter; "X took over the shelter (or bush) of Y". When `how` is silence the sentence must not say that X knows of a death |
| Inspector, Knowledge tab | At each bush and shelter this human knows: who **it believes** owns it, or that it is its own, and from whom it was inherited |
| World Status, shelter rows | The builder is shown today. It stays, and is not called the owner, since nobody in the world has to agree |
| Activity label | "Going to ask for food" |
| Inspector, Relationships tab | Whether **this human** believes the group shares food, since when, and from whom it heard it |
| World Status, group list | How many members of the group hold the rule, for example "4 of 6" |
| Inspector and human card, stage 2 | The role label |

A new activity kind also needs an entry in `ANIMATIONS` (`rendering/art/animations.ts`) and `WORK_KINDS` (`world/workSpots.ts`) [verified: the first is a closed `Record`]. It reuses the giving pose; no new art.

## 9. Determinism, switch and saves

- **Random streams:** the rules make no draw. Every choice is a threshold, with ties by id. If tuning ever needs noise, it uses `deriveSeed(seed, 'exchange')`, never `world.rng`. An offered `ask_food` or a gift to a needy member does draw picker noise from `world.rng`, as every offer does [verified: `ai/utility.ts`, `createPicker`], so worlds with the feature on differ from the same seed with it off.
- **Off:** no new key, no offer, no draw. The prototype copy with the block absent gave the same final hash as the unmodified code in all 20 worlds of 43 200 ticks [measured]. All golden hashes and `BALANCE_OUT` stay identical (Y4).
- **On in New Game:** only the current New Game hash is retaken, once, in the gate step. A copy of the config without `exchange` and `ownership`, and with `shelterAccess` as today, must keep the hash of `main`.
- **Old saves:** no block means off, and it stays off.
- **Save schema:** one bump for the whole theme, in step 2. The number is the next free one when the stack enters `main`; 25 is provisional, not claimed. The upgrade changes nothing. The load check is named by feature, `hasExchange`: off allows no `shareRule`, no `askedFoodTick` and no `ask_food`; on requires valid shapes.
- **Ownership** follows the same rules: no draw, claims compared by tick and then by id, `ownership` absent means no new key. Leaving places out of a route changes which offers are made, so worlds with it on differ from the same seed with it off. `hasOwnership` checks saves: off allows no `owners`, no `visits` and no `death`; on requires valid shapes. `inheritedFrom` and `death` with `inherit: false` are rejected.
- **Inheritance** makes no draw either. All its choices are comparisons of rank, birth tick and id. `inherit: false` must give the same hash as a build without it: true for the prototype on the one world checked, 30 days [measured].
- **Kin** are known at once, as in D-083. The rank of an heir comes from `population.records`, but **only** its parent links and `bornTick`; `diedTick` is never read, since that would tell a human of a death it does not know. A test enforces it. For respecting, `decisionSystem` works out which believed owners are kin and passes the ids in one new optional field, `DecisionInput.kinOwners`. The world itself is not passed.
- **Shelter rule:** New Game leaves out `shelterAccess` when `ownership.shelters` is on (Q13, answered: yes). The code stays for older saves, which keep their rule.
- **Replay:** no new command.

## 10. Performance budget

**Today at 50 humans** [measured, not on a quiet machine]: New Game `normal`, communities on, ticks 3 000 to 6 000.

| Seed | Mean | p99 | Note |
|---|---|---|---|
| 400 | 8.9 ms | 18.9 ms | Quietest of the three |
| 401 | 17.3 ms | 34.9 ms | Another session's runs were on the machine |
| 402 | 30.8 ms | 85.8 ms | The same, heavier |

Later in the same worlds (ticks 14 400 to 17 400) the means were 4.5, 6.9 and 12.6 ms. The spread is mostly the machine, so these are **not a baseline**: step 1 measures again alone on a quiet machine. The best number on record is the theme A gate: means up to 15.6 ms at 50 humans with communities off, against a limit of 15 (PROGRESS, 2026-12-24). There is no free margin to plan with.

Budget, at 50 humans:

| Item | Limit |
|---|---|
| Theme C code per tick, timed on its own as C9 of theme A did | p99 <= 0.25 ms |
| Full decisions per human-day, on against off | <= 1.05x |
| Save size | +2% at most, ownership beliefs included |
| Whole tick, on against off | Reported, not judged: it follows the machine and the number alive |

The cost to watch is route search. `shareTargets` searches a route for **every** hungry human in view, with no cap [verified: `ai/share.ts`]. Wider giving must sort by distance and stop at `social.maxCandidates`, as `askTargets` does, on the new path only, so that off stays identical.

## 11. Measurements

Copy of `bbd14b1`, New Game, 6 founders, 43 200 ticks (30 days), one process per world, 10 at a time on a 12-thread machine in use by another session. 200 runs, about an hour and a half in all, more than planned. Pilot seeds 400 to 419. Times are not to be trusted; world results are exact for the seed.

**Today, seeds 400 to 409:**

| | `normal` | `hard` |
|---|---|---|
| Human-days | 2 974 | 2 691 |
| Time carrying 2 or more food / any wood | 80% / 39% | 63% / 30% |
| Time hungry (under 40) and empty-handed | 0.64% | 1.75% |
| Gifts, and of these between members | 105, 31 | 215, 42 |
| Food eaten that was a gift | 1.0% | 2.2% |
| Deaths from hunger / thirst | 0 / 0 | 0 / 5 |

**The rule against today, seeds 400 to 419** (all of section 5 with `obeyAbove` 0.4):

| | `normal` off, on | `hard` off, on |
|---|---|---|
| Member gifts per 100 member-days | 1.36, 5.81 (4.3x) | 2.48, 14.43 (5.8x) |
| Share of gifts that stay inside a group | 22%, 52% | 21%, 66% |
| Seeds with 3 or more member gifts | not counted, 13 of 20 | not counted, 18 of 20 |
| Members' time hungry and empty-handed | 0.42%, 0.22% (0.52x) | 1.53%, 1.27% (0.83x) |
| Births | 226, 240 | 195, 175 (0.90x) |
| Alive at the end | 225, 239 | 189, 172 (0.91x) |
| Hunger and thirst deaths | 0, 0 | 15, 12 |

**Food gaps, seeds 410 to 419.** A gap starts when a human carries no food with hunger under 70, and ends when either is no longer so:

| | `normal` off, on | `hard` off, on |
|---|---|---|
| Members' gaps with a gift in them | 6.6%, 28.9% | 9.4%, 28.7% |
| The same for people in no group | 14.6%, 14.3% | 10.3%, 12.0% |
| Members' time spent in a gap | 3.0%, 2.6% | 7.9%, 8.9% |

**Ownership** was measured afterwards on seeds 1100 to 1109, 120 runs in about 39 minutes on the same busy machine, `obeyAbove` 0.5. Results are in section 5a. The prototype without its blocks gave the same hash as `main` on the one seed checked (4 000 ticks).

**Inheritance** was measured last, on seeds 1120 to 1129 for 60 days: 40 worlds, and 10 more for the variant of Q20. With 10 repeated runs, which gave identical hashes, it took about 40 minutes, more than the 20 to 30 planned. Results are in section 5a. In the prototype a death is seen by distance alone, and no event is made.

What this says:

- **The mechanism works and is targeted.** Members are fed three to four times as often, and people outside groups see almost no change. This is the strongest evidence, because the second row is a control inside the same worlds.
- **It moves food, it does not add any.** On `hard`, members spent slightly **more** time in a gap. Time hungry and empty-handed fell on `hard` for seeds 400 to 409 (0.77x) and rose for 410 to 419 (1.15x). No benefit on `hard` can be claimed.
- **Births on `hard` are the main risk.** Seeds 400 to 409 gave 0.77x, lower or equal in every seed; seeds 410 to 419 gave 1.07x. Together 0.90x, exactly on the usual limit. The cause is not known: with asking off it was still 0.84x on the first ten seeds.
- **Pairing helps little.** Worlds part ways at the first different act, so two arms of one seed are nearly two different worlds. One seed's births vary by about 2 to 4 between arms.

Chance of passing, from drawing 40 seeds with replacement out of the 20 (out of 10 for E5) [measured, optimistic by nature since the pilot chose the rows]: E2 0.99 and 1.00; E4 0.99 and 1.00; E5 1.00 and 1.00; births at 0.9 or more: 1.00 on `normal`, **0.47 on `hard`**.

Differences between prototype and design: `obeyAbove` 0.4, no cap on route searches, `ask_food` does not hold its work tile, no load check, no animation. The number of humans holding the rule was 73% (`normal`) and 76% (`hard`) of member time. Worlds with 30 or 50 founders were not measured with the rule on.

## 12. Acceptance

Fixed before any gate run. Paired seeds, 43 200 ticks, 6 founders, `normal` and `hard`, arms **off** (theme C absent), **stage 1** (sharing rule, no ownership, kin beds as today), **on** (everything), **ignored** (ownership is claimed and told, but never respected; harness only) and **friends** (the control of section 3: covered means affinity 15 or more, no rule; harness only, not a shipped option). That is 400 worlds of 30 days: about 2 hours at the speed of the pilot, before the longer runs for inheritance below.

**Seeds: 900 to 939, extension 940 to 979, second gate after a change of rules or of `main` 980 to 1019.** Earlier gates used 0 to 42, 60 to 139 and 200 to 279 [verified: docs]. Theme B has set aside 300 to 859 [verified: `V3_CULTURE.md` section 12 on `docs/v3b-design`]. This pilot used 400 to 419, inside that range, before theirs was known: theme B did not see these results, but should be told. They must not be used to accept theme C.

| # | Metric | Pass | Pilot, `normal` / `hard` |
|---|---|---|---|
| E1 | Feature off: golden hashes and `BALANCE_OUT` | Identical | Identical (hashes) |
| **E2** | Member gifts per 100 member-days, on against off, pooled | **>= 2x and one-sided paired permutation p < 0.05** | 4.3x / 5.8x |
| **E3** | Seeds with at least 3 member gifts in 30 days: how often it happens at all | **>= 50% / >= 75%** | 65% / 90% |
| **E4** | Share of all gifts that stay inside a group, on minus off | **>= 15 points** | +30 / +45 |
| **E5** | Members' food gaps with a gift in them, on against off; and the same for people in no group | **>= 2x; and people in no group not below 0.8x** | 4.4x, 0.98x / 3.0x, 1.17x |
| E6 | Share of member time holding the rule; refusals among answers by someone with food; rules dropped | Reported | 73%, 5% / 76%, 9% |
| E7 | Hunger and thirst deaths | Fails only if higher and p < 0.05 | 0 against 0 / 12 against 15 |
| E8 | Births, alive at the end, conversations, on against off | Each >= 0.90; 0.85 to 0.95 extends once to 80 seeds | 1.06 / **0.90**, births |
| E9 | Cost at 50 humans (section 10) | All limits met | Not measured |
| E10 | Mean generosity of the living, on minus off (feedback through trait drift) | Within 0.05 | +0.006 / +0.011 |
| E11 | E2 and E4 for **friends** against **on** | Reported, with a plain statement of what the group adds | Section 3 |
| E12 | 50 founders, 10 seeds x 28 800 ticks, `normal`: E2, E5 | Reported | Not measured |
| E13 | Owner's manual check: events, Inspector, World Status, texts | Reads well | |

- **E2 to E5 are required on both presets.** `hard` is where food is short, so a food rule that fails there has failed.
- **No row is downgraded after a gate run.** A failed required row means theme C does not reach `main`; a new attempt needs changed rules, the owner's word and the unused range.
- **The gate must be able to fail.** Two broken builds are run on 10 pilot seeds first: a rule that is held but ignored must fail E2, and a rule that covers everyone in view must fail E4.
- Hunger relief is reported (time hungry and empty-handed, time in a gap), not required, because the pilot does not support it on `hard`.

**Ownership.** Same seeds, both presets required. Effect is judged against **ignored**, harm against **stage 1**, so that neither hides behind the sharing rule.

| # | Metric | Pass | Pilot, `normal` / `hard` |
|---|---|---|---|
| **O1** | Seeds with at least 3 owners among the living at day 30 | **>= 75%** | 9 of 10 / 10 of 10 |
| **O2** | Uses by outsiders who knew of the claim, as a share of all uses, **on** against **ignored**; bushes and shelters each | **<= 0.67x** | 0.10x, 0.10x / 0.16x, 0.10x |
| **O3** | A choice, not a law: share of cases where a known claim is respected; bushes and shelters each | **50% to 95%** | 84%, 85% / 88%, 78% |
| O4 | Hunger and thirst deaths | Fails if higher and p < 0.05 | 0 against 0 / 1 against 1 |
| O5 | Time with critical hunger | <= 1.25x, or under 0.05% of the time | 0.01% / 0.4x |
| O6 | Share of rest spent outdoors | <= 1.15x (the limit of D-083) | 1.04x / 1.00x |
| O7 | Wolf bites per human-day, both presets pooled, since there are only about 40 per arm | <= 1.25x (the limit of D-083) | 1.05x; alone 0.84x / 1.26x |
| O8 | Births, alive at the end, conversations | Each >= 0.90; 0.85 to 0.95 extends once to 80 seeds | **0.79x** / 1.33x, births |
| O9 | 50 founders, 10 seeds x 28 800 ticks, `normal`: O4 to O7, and bushes claimed as a share of all | O4 and O5 must pass, the rest reported | Not measured |

- O4 to O8 are limits against harm, as required as O1 to O3. Time hungry and empty-handed is reported next to O5: it rose to 1.3x on `normal` in the pilot and fell to 0.76x on `hard`.
- Drawing 40 seeds out of the pilot's 10 gives O2 a chance of 1.00. For births it gives 0.02 on `normal` and 1.00 on `hard`, which mostly shows how little ten worlds say about births.
- E2 to E8 are judged on **on**, so the sharing rule must also hold with ownership in place.
- A broken build for O2 is the **ignored** arm itself: judged as if it were **on**, it must fail.

**Inheritance.** Two arms on the same seeds, run to **60 days** (86 400 ticks) because the first inheritance comes between day 15 and day 33: **on**, and **no inheritance** (`inherit: false`, harness only). The rows above read **on** at day 30.

| # | Metric | Pass | Pilot, `normal` / `hard` |
|---|---|---|---|
| **I1** | Seeds where at least one place is inherited and then used by the heir | **>= 75%** | 10 of 10 / 10 of 10 |
| **I2** | Shelters of the dead who left kin, called their own by kin 10 days later, on minus no inheritance. Bushes: the same, reported only | **>= +20 points** | +45 / +46; bushes +5 / +12 |
| **I3** | Shelters that have an owner at day 60, per world. Required, since Q20 is answered (a) | **>= 2 on average** | 3.2 / 2.6, five seeds each |
| I4 | Harm at day 60, on against no inheritance: the limits of O4 to O8 | As O4 to O8 | None exceeded; births 0.97x / 1.08x |
| I5 | Ways, rank of the heir, takings from a living owner, disputes, most shelters held by one human | Reported | See section 5a |

- The limits of I1 and I2 were written down before the pilot ran. For bushes I2 was missed, and became a reported figure for that reason. I3 was written after the pilot, because only the pilot showed the weakness.
- Since Q20 is answered (a), kin can also regain a shelter by use in the arm without inheritance, so the gain in I2 may shrink. That combination was not measured, and stop point 2 must show it before the gate.
- With these arms the gate is about 640 world-months instead of 400: some 3 hours at the speed of the pilot, not 2.

Stage 2, only if it is built: R1, the feature changes no world apart from its tally; R2, at least 60% of humans with a label still have it 5 days later; R3, agreement between label and archetype, reported.

## 13. Implementation steps

### One linear stack

Owner instruction, 2026-12-24: stacked pull requests, merged into `main` once, because theme B is built in parallel. There are no parallel tracks: the view and the roles could have been built side by side, but are placed in order.

`feat/v3c` is the integration branch, made from `origin/main`. Each pull request has the branch of the step before as its base; the lowest one has `feat/v3c`. **Nothing reaches `main` until the gate of step 10 has passed and the owner approves.**

| Step, in this order | Branch | Work | Level | Tests |
|---|---|---|---|---|
| 0. Design | `docs/v3c-design` | This document, after the owner's answers. Its commit is the bottom of the stack | GREEN (docs) | None |
| 1. Measure | `feat/v3c-1-measure` | Observer and gate functions for E2 to E12, O1 to O9 and I1 to I5 in `tests/balance/`; today's tick time again on a quiet machine | GREEN | Observing changes no world; verdict functions; broken cases |
| 2. Data | `feat/v3c-2-data` | Types, `exchange` and `ownership` config, validation, schema, load checks, all optional keys of the theme | YELLOW | Old, new and malformed saves; off identical |
| 3. Rule and gift | `feat/v3c-3-rule` | `ai/shareRule.ts`, `social/shareRule.ts`: begin, spread, wider giving, end; its events and sentences | RED, Thai approval | Each row of the section 5 table; disagreement; leaving; off identical; same seed same world; save and reload mid-run; replay |
| 4. Ask | `feat/v3c-4-ask` | `ask_food`: decision, answer, refusal, drop; animation entry, work tile, activity label | RED, Thai approval | Each answer; other gone, dead, in a shelter or in a conversation; pause; critical need wins; same seed |
| **Stop point 1** | | E2 to E5 and E8 on the 20 pilot seeds. **If they fail, stop here:** no UI is built and nothing has touched `main` | Owner decision | |
| 5. Bushes | `feat/v3c-5-bushes` | `ai/ownership.ts`, `social/ownership.ts`: claim, tell, confirm, lapse, dispute, respect, mind; bushes only; events and sentences | RED, Thai approval | Each row of section 5a; critical need wins; death of the owner; unknown place not learned; off identical; same seed; save and replay |
| 6. Shelters | `feat/v3c-6-shelters` | The same for shelters; `shelterAccess` out of New Game when it is on | RED (amends D-083 to D-085) | Respect at rest and at building; wolf alarm; full shelter; older saves keep kin beds |
| 7. Inheritance | `feat/v3c-7-inherit` | `ai/inheritance.ts` (rank, who is the heir), `social/inheritance.ts` (death seen, told, silence; taking over); its event and sentence | RED (amends V2 Q10), Thai approval | Each row of the two tables in "Inheritance"; no `diedTick` read; place unknown, nothing inherited; owner comes back; second generation; `inherit: false` identical; same seed; save and replay |
| **Stop point 2** | | O1 to O8 on 20 pilot seeds (1100 to 1119), bushes and shelters also apart; I1 to I4 on seeds 1120 to 1129, 60 days. **A part that does harm is taken out here** | Owner decision | |
| 8. View | `feat/v3c-8-view` | Inspector and World Status | YELLOW, Thai approval | View changes nothing; no simulation import |
| 9. Roles (stage 2) | `feat/v3c-9-roles` | Tally, `roleView.ts`, label. Last before the gate, so it can be left out by moving one base | YELLOW, Thai approval | R1; fading; view not imported by the simulation |
| 10. Gate and on | `feat/v3c-10-gate` | Section 12; New Game on; golden hash retaken; decision log, PROGRESS, TASKS, MODULES, TESTING, README | RED | Section 12 |
| 11. Into `main` | `feat/v3c` to `main` | One merge, then the tag, each on the owner's word | RED | Full checks on the merge result |

Every step ends green on type check, lint, `jsdoc:check`, tests and build. CI runs for stacked pull requests too, since the workflow has no filter on the base branch; a push to `feat/v3c` alone is not checked [verified: `.github/workflows/ci.yml`]. So the pull request from `feat/v3c` to `main` is opened early, as a draft, and shows conflicts with `main` as they appear.

### Keeping the stack current with `main`

- **How:** merge `origin/main` into `feat/v3c`, then each branch into the next one up, in order. Merge, not rebase: no force push, and review comments stay in place. The checks run on every branch after it.
- **When:** before step 1; at the start of each step; as soon as anything lands on `main` that touches the table below; and always right before the gate.
- **After each update:** with `exchange` and `ownership` removed from the config and `shelterAccess` put back, golden hashes and `BALANCE_OUT` must equal those of the `main` just merged in.
- **If `main` changes New Game behaviour after the gate,** the gate runs again, on 980 to 1019, before the merge.

**If theme B lands first.** Theme B's design plans the opposite: theme C enters `main` first, and theme B renumbers and runs its own gate afterwards [verified: `V3_CULTURE.md` section 13]. That order is recommended here too (Q10). If it changes, theme C merges `main` in, takes the next free numbers, and runs its pilot again before its gate, because customs such as keeping more food in hand reduce the very need that gifts answer.

| Likely conflict | Rule |
|---|---|
| `SAVE_SCHEMA`, and its comment, upgrade steps and load checks | One number for the theme, set in step 2, corrected once when `main` moves. Checks named by feature, not by number |
| Decision and task ids | `D-C1`, `T-C1` and so on in the stack. Real ids are given just before step 11. Code comments point to sections of this document, so they need no change |
| `DECISION_LOG`, `PROGRESS`, `TASKS`, README | Edited only in step 10 |
| `SimEvent`, `Activity.kind`, `ANIMATIONS`, `WORK_KINDS`, `eventGroups.ts` | Keep both sides, one block per theme |
| `SimConfig`, `featureConfigs.ts`, `configValidation.ts` | One optional block per theme; types and validator in a new file, one import line |
| `decideByUtility` | The order of offers decides which noise value each gets. Theme C's offer comes first, theme B's after it, as theme B's design states |
| `endConversation` | One call per theme. `afterConversation` already sits there, and the rule spreads inside it, so theme C adds no line |
| Golden hashes | **Never pick a side.** Retake after the merge, only in step 10, and prove that removing `exchange` and `ownership`, with `shelterAccess` put back, gives the hash of `main` |
| `th.ts`, `en.ts` (355 and 362 lines) | New strings go in a file per theme, spread into the tables. Both themes in the old files would pass 400 lines |
| Files over 380 lines (`conversation.ts`, `commands.ts`) | No new logic |
| `DecisionInput` | Theme C adds one optional field, `kinOwners`. Theme B adds none |
| `ai/resourceTargets.ts`, gathering | Theme C filters **which** bush is chosen (`bushRoute`). Theme B's `store` custom changes **how much** gathering is wanted (`considerGather`), and its `basket` how much is carried. Different functions, but the effects meet: more gathering means more claims and fewer free bushes. Theme B's gate runs with ownership on, and should watch O5 |
| Shelters | Theme B does not touch shelter rules. Its meeting place is a tile, not a property |
| Seeds | Theme C: pilots 400 to 419 and 1100 to 1129, gates 900 to 1019. Theme B: 300 to 859 |
| `inventoryCapacity` | Theme B wants one `foodLimit` function. Theme C reads only what is carried, never the capacity |

### When an earlier pull request changes after review

1. Fix it on the **lowest** branch that owns the code, never on a later one.
2. Merge that branch into the next, and so on to the top. Solve each conflict once, at the first branch where it appears, and run the checks there before going up.
3. A change of behaviour in steps 3 to 7 makes the stop-point runs, and the gate if it has been run, out of date. Repeat it.
4. A change of data shape in step 2 is free until step 11, because no released save holds it. Test saves made on the stack are thrown away.

**Final merge:** from the top down, each branch into the one below it, ending in `feat/v3c`; check that its tree equals the tree that passed the gate; then one merge commit into `main`. No squash, which would break the ancestry of the branches above.

### What is held back, and whether it costs

- **Step 1 (measuring) and step 2 (data)** do nothing for `main` on their own. Holding them back costs nothing.
- **There is no speed step in theme C.** If step 1 finds that `main` itself misses the 15 ms limit on a quiet machine, that is a problem of `main`, and holding the fix in this stack would be a real cost. It would go to `main` as its own task (Q11).
- **Theme B waits.** Its gate runs only once theme C is in its stack, so every step here delays it. Ownership makes the stack two steps longer and inheritance one more. Inheritance is its own step so that it can be left out by moving one base, and shipped later. By the answer to Q4, roles leave this stack if theme B is waiting when stop point 2 is reached, and ship later on their own.

## 14. Risks

| Risk | Handling |
|---|---|
| Births fall on `hard` | The likeliest failure (0.90 in the pilot, 0.47 chance to pass at once). E8 with its extension; the stop point; first cure is to drop asking or raise `keepFood` |
| The rule adds little beyond friendship | Said openly (section 3); E4 and E11; Q6 |
| A rule nobody breaks looks like physics | `obeyAbove` 0.5; E6 reports refusals |
| Gifts raise generosity, which raises gifts | E10; drift is limited to 0.2 and returns 10% a day (D-091) |
| Food is so plentiful that players see no point | True on `normal`; the Event Log and World Status show who shares. Changing the food model is out of scope |
| Ownership harms births, or bites rise | O6 to O8, stop point 2, bushes and shelters switch apart; options in section 5a |
| Bushes run out in large worlds and newcomers go hungry | Critical hunger ends respect; at most 3 bushes each; claims lapse; O9 |
| Families lose the bed the engine keeps for them today | Accepted by Q13; kin may use each other's shelters, and inherit them; O6 |
| Inheritance is invisible for bushes | Measured and said openly: +5 and +12 points. I2 judges shelters |
| Shelter claims die out after the first month, inherited or not | Q20; I3 |
| A few families end up with all shelters | Claims lapse in 5 days, and at most one shelter per human is claimed by use (Q20); I5 reports the most held by one human (1.6 and 1.2 in that variant) |
| Inheritance tells a human something it cannot know | Heirs act only on their own memory; no `diedTick`, no new location; a test for each |
| Being minded is rare (2 to 3 times per world), so owners seem not to care | The visible effect is where people go, not quarrels; O2 and O3 measure that |
| Rare in small worlds | E3 sets a floor; 7 of 20 pilot worlds on `normal` had fewer than 3 member gifts |
| Extra decisions cost ticks at 50 humans | E9; cap on route searches |
| A long stack is hard to review and to keep current | Ten steps with two stop points, rules above |
| Themes B and C change food behaviour together | Theme B's gate runs with theme C in place |
| Later rules, leaders or trade need more | A second rule is a second optional field. A rule that **all** members must hold would need a new decision, since D-103 allows disagreement |

## 15. Decisions this would amend

- **V1 exclusion "complex economy"** (`V1_SPEC.md`), lifted for exactly this: gifts and requests of food, one group rule, personal ownership of shelters and food bushes as a belief, and roles as a view. Still excluded: barter, money, prices, markets, debt, rent, wills, group property and enforced property law. Inheritance by kin is included, as a belief (Q16). Q1 was answered when ownership was not part of it, so this wording replaces its option (a).
- **D-069:** a rule holder may also feed a believed member who is needy but not yet hungry.
- **D-103, D-104:** a group belief may hold a rule; rules spread without the 1-hop limit of facts.
- **D-083, D-084, D-085:** in New Game worlds with ownership on, shelters are owned by belief, and the engine keeps no bed for kin (Q13). D-062 stays: 3 beds, 5 shelters.
- **V2_POPULATION_GENERATIONS Q10** ("no grief or death notice"): a death can be seen, or told once by someone who saw it. Still no grief and no general notice (Q19).
- **V3_SPEC section 4:** order and content of the stages; "property law beyond what the design proves necessary" stays out of scope.

## 16. Owner questions

Kept for their options and trade-offs. Needed only because of inheritance. All are answered in section 17.

| # | Question | Options | Recommendation | Trade-off |
|---|---|---|---|---|
| Q18 | Who inherits? | (a) children, then the co-parent, then other kin; within a rank the elder; (b) the co-parent first; (c) all heirs of a rank share the place as owners | **(a)** | Uses only kinship that exists. Children live longest after the owner, so places stay in the family: they took 60 to 67% in the pilot. (b) mostly delays the same result, since the co-parent is about as old as the dead. (c) is group property, which stays excluded. Younger siblings get nothing of their own, but may use the place as kin |
| Q19 | How may a death become known? This amends an approved answer (V2 population design, Q10: no death notice) | (a) seen, told once by a witness, or silence for 5 days; (b) silence only; (c) every relative knows at once | **(a)** | (a) follows what each human can know. (b) needs no change of that answer and still covers about half of the takings, but heirs always wait, and a human who watched its mother die goes on treating her bush as hers. (c) is simplest and breaks D-016 in spirit |
| Q20 | Can a shelter without an owner get one again? | (a) yes, by use, like a bush: the third rest there, at most one per human; (b) no: only builders and their heirs, as answered so far; (c) shelter claims never lapse while the owner lives | **(a)**, checked at stop point 2 | Without it almost no shelter has an owner by day 60, inherited or not. (a) uses one rule for both kinds of place, but someone other than the family may take a house. Births on `hard` were lower in five worlds. (b) is simplest, and ownership of shelters fades from the world. (c) keeps houses for absent owners |
| Q21 | Approve `inherit: true` and the rows I1 to I5, before any gate run? | (a) yes; (b) change them now | **(a)** | I2 requires an effect on shelters only. The +20 points set for bushes beforehand was not reached, so requiring it would knowingly plan a failure; the figure is reported instead |

## 17. Owner answers

2026-12-24. All as recommended, except Q2 and Q16.

| # | Question | Answer |
|---|---|---|
| Q1 | How far is the V1 exclusion "complex economy" lifted? | Gifts, one rule, roles as a view; no barter, no medium of exchange. Widened by Q2 to ownership: exact wording in section 15 |
| **Q2** | Ownership (C1) | **Changed: yes.** Shelters and food bushes can be owned. Ownership is a belief, others choose whether to respect it, and the owner likes those who do not less. The recommendation had been to add nothing |
| Q3 | When is barter built (C2)? | Only after the demand test of section 6 passes |
| Q4 | Roles (C4) | Labels in the UI. In this stack, or later on their own if theme B is waiting |
| Q5 | What follows from breaking the rule (C3)? | The refused human likes the refuser less, and may stop believing the rule |
| Q6 | Must exchange make groups matter for births or survival? | No. It must matter for who feeds whom; births and survival are guarded |
| Q7 | Must E2 to E5 pass on `hard` too? | Yes |
| Q8 | May a rule be told on without the 1-hop limit? | Yes |
| Q9 | Values of sections 4 and 12, seeds 900 to 1019 | Approved as starting points. The `ownership` values and rows O1 to O9 were added later and approved by Q17 |
| Q10 | Which theme enters `main` first? | Theme C |
| Q11 | May a speed fix for `main` go outside the stack? | Yes, as its own task |
| Q12 | `communities.settle` | Stays off |
| Q13 | Does belief replace the bed the engine keeps for kin (D-085)? | Yes, in new worlds: anyone may enter while a bed is free, and chooses whether to respect the owner |
| Q14 | How does a bush get an owner? | By use: the third trip, at most 3 bushes each |
| Q15 | Who may use an owned place without offence? | Fellow members who hold the sharing rule, and kin; the owner also overlooks people it likes |
| **Q16** | What happens to an owner's places at death? | **Changed: they are inherited.** The recommendation had been to let claims fade. Design in section 5a, "Inheritance" |
| Q17 | Values of `ownership` and rows O1 to O9 | Approved. `inherit` and rows I1 to I5 were added later: Q21 |
| Q18 | Who inherits? | Children, then the co-parent, then other kin; within a rank the elder |
| Q19 | How may a death become known? | Seen, told once by a witness, or silence for 5 days. Amends V2 population Q10 |
| Q20 | Can a shelter without an owner get one again? | Yes, by use: the third rest there, at most one per human; checked at stop point 2 |
| Q21 | `inherit: true` and rows I1 to I5 | Approved, before any gate run |

## 18. Verification of this document

Docs only: no file under `src/` or `tests/` changed, and no type check, lint, test or build was run for it. The prototype lives outside the repo and is thrown away; its code did not follow the code rules and must not be copied.

Not verified: today's tick time on a quiet machine, the cost of theme C code, 30 or 50 founders with the rule on, `easy`, the sharing rule judged beyond 30 days, `settle` on with the rule, `obeyAbove` 0.5, how steady a role label is, why births fell on `hard` in half of the pilot, ownership with 30 or 50 founders or on `easy`, shelters owned without bushes, any effect of ownership or inheritance on births, inheritance together with shelters claimed by use against the same without inheritance, inheritance with more than 6 founders or beyond 60 days, and any combination with theme B.
