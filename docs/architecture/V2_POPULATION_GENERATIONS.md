# V2 Design (stub): Population Growth and Generations

Status: **Stub, not approved.** Theme 3 of V2 (`v2.2`, D-051). This file records known risks and options so that the real design can start from them. It chooses nothing. No code has changed.

Markers: **[verified]** = checked in the repository at the commit this file was written. **[unverified]** = estimate or assumption, not checked.

D-051 requires that a major architecture risk of this theme is written down before approval. This file is that record.

## 1. What the theme means

Humans are born, age and die, so the world has generations. The V1 and V2.0 designs assume a small, fixed group with no death.

## 2. Assumptions that break

| # | Current fact | Why it matters |
|---|---|---|
| B1 | No death (D-008). Critical hunger or thirst only slows a human. [verified] | Death, aging and births need new rules. This changes a confirmed decision, so it is RED. |
| B2 | The human count is set when the world is created (`config.humanCount`, 1 to 30 in the New Game screen, D-055). `createWorld` throws if there are fewer spawn tiles than humans. [verified: `createWorld.ts:24-26`, `newGameOptions.ts`] | Births need spawning at run time, and a population cap. |
| B3 | A 30-human world is about 11 MB of JSON. Saves moved to IndexedDB for this reason (D-055). [verified] | Growth beyond 30 makes saves and the dev log larger. Dead humans must either be kept (history) or dropped (loss of data). |
| B4 | Humans are named by number and coloured by index (D-055). Archetype is picked by `i % ARCHETYPES.length` (three archetypes now; T-031 plans six). [verified: `createHumans.ts:54`] | A child needs a name, a colour and traits. Rules for inheritance are new. |
| B5 | Relationships, memory and heard facts are stored per human, and relationships are per pair. [unverified: size growth with N not measured] | Cost and size may grow faster than linearly with population. |
| B6 | Conversation partner choice and perception look at nearby humans. [unverified: complexity per tick not measured] | Tick time may grow with population. Needs a measurement at 30, 100 and 300 humans before any design. |
| B7 | The knowledge boundary: decisions read only `DecisionInput` (V2_KNOWLEDGE_TRANSFER R5). [verified] | Inheritance of knowledge from parent to child must pass through memory or hearsay, not through shared state. |
| B8 | Golden hashes and balance numbers are tied to the current seed streams (X4, X5 in `V2_SPEC.md`). [verified] | Population rules must be off by default, and must draw no random number while off. |
| B9 | The Creator Intervention design recommends leaving add and remove human to this theme (its Q2, not yet answered by the owner). [verified] | The two themes share the "add or remove a human" code. Design theme 3 so that the same function serves both. |

## 3. Options

Not ranked. Each needs a design and an owner decision.

| Option | Idea | Main cost |
|---|---|---|
| P1 | Fixed cap. Births stop at `maxHumans`. Death is optional. | Smallest change. Still needs a life cycle and spawn rules. |
| P2 | Full life cycle. Age, death by old age, births from pairs with high affinity, inheritance of traits with noise. | Changes D-008. New balance work. Save and tick cost grow. |
| P3 | Same as P2, with a generation record (parents, birth tick, death tick, cause) kept apart from live humans. | Gives history for later theme work. Needs a save size plan. |

## 4. Risks to settle in the design

- Save size and speed with hundreds of humans. A plan is needed: compact stored form, archive of the dead, or a cap.
- Tick time with large N. Measure first; spatial indexing may be needed.
- Balance. Population growth can crash the food supply. The food model (D-010, D-047) was tuned for three to thirty humans.
- Determinism. Births and deaths must use a derived RNG stream so old seeds do not move.
- UI. The Inspector and Event Log are built for a short list of humans.
- Death events need clear Event Log text, and the owner must decide whether the Creator sees the cause of death.

## 5. Open questions for the owner

| # | Question |
|---|---|
| Q1 | Is death in scope for `v2.2`, or only births under a cap (P1)? |
| Q2 | Maximum population the world must support? |
| Q3 | Do children inherit traits, knowledge, both or neither? |
| Q4 | Are dead humans kept as records? |
| Q5 | Should this wait for `v2.1`, so that add and remove human share one command? |

## 6. Next step

Owner answers Q1 to Q5. Then: measurement task (tick time and save size at 30, 100 and 300 humans, no `src` change), then a full design with requirements, state transitions, save schema, test plan and step plan, as in the two other V2 designs.
