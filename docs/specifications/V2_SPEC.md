# V2 Specification

V2 extends the V1 life simulation toward civilization. It has three themes, built as three separate milestones in this order (D-051). IDs such as D-051 refer to `docs/decisions/DECISION_LOG.md`. V1 behaviour is described in `V1_SPEC.md` and stays valid unless a theme below says otherwise.

Status: **The V2 themes are approved and done.** This document summarizes scope and links to the design of each theme. The theme designs hold the detail; this file does not repeat them.

## Themes

| Milestone | Theme | Design | Status |
|---|---|---|---|
| `v2.0` | Knowledge transfer in conversation | `docs/architecture/V2_KNOWLEDGE_TRANSFER.md` | Done. Design B "hearsay lure" accepted (D-053, D-056). Tag `v2.0` at `28f41c7`. |
| `v2.1` | Creator intervention | `docs/architecture/V2_CREATOR_INTERVENTION.md` | Design approved (D-078). Done, accepted by the owner (D-079). Tag `v2.1` at `176d26e`. |
| `v2.2` | Population growth and generations, with wolves | `docs/architecture/V2_POPULATION_GENERATIONS.md` | Design approved (D-081). Implemented and measured (steps C0 to D). Done. M9 passed (D-090). Tag `v2.2` at `ab655c5`. |

Each theme needs its own design, owner approval, verification and tag before the next one starts (D-051).

## v2.0 Knowledge transfer (done)

After a completed conversation each side tells one first-hand fact (water, food or shelter) into the listener's `Memory.heard`, with source, time and confidence.

- First-hand memory is never overwritten by hearsay.
- A heard fact only lures Explore while no source for that need is known. The human must still walk to the place and see it.
- No second-hand passing, no food amounts, no map marker (D-053).
- Known limitation: hearsay reaches about half of the seeds (D-056). Wider spread needs a change to what is told and is not approved.

## v2.1 Creator intervention (approved, D-078)

The Creator may change the running world with a small set of actions: place food, set food amount, move a human, set a need, set a trait. It leaves out removing bushes, changing terrain and shelters, adding or removing humans, and deer, wood-tree and inventory edits (design sections 2.2 and 15).

Requirements that hold for the whole theme:

- Every change is a `Command` applied at the boundary between two ticks. UI and rendering never mutate `WorldState` (D-013).
- Commands are recorded with their tick, saved with the world, and can be replayed from tick 0.
- Inhabitants do not learn that a Creator exists (VISION principle 9; D-004). No Creator concept in `Memory`, `Experience`, `Percepts` or `DecisionInput`.
- With no commands, behaviour is unchanged: golden hashes and balance numbers do not move.
- This theme ends "V1 only observes". It also changes the save format (design section 6).

## v2.2 Population growth and generations (approved design D-081, implemented)

Inhabitants have a sex, are born, age and die, in New Game worlds only. A child is born to a male-female adult pair with high affinity on both sides, beside the mother, with inherited traits and no knowledge. Death comes from old age, or from HP lost to hunger, thirst or wolves; the dead leave the world and keep a life record. Wolves attack humans resting outdoors and cannot enter shelters. The Creator can add and remove humans. Values, prerequisites (merging `feat/shelter-object` and `fix/find-water-early`, cost and save size work first), metrics and open questions are in `docs/architecture/V2_POPULATION_GENERATIONS.md`. D-081 amended D-008 and added wolves to the D-051 scope.

Result (step D, design sections 12 and 15): M1, M2, M4, M5 and M6 pass. M3 passes in a window widened to 57 600 ticks (16 of 20 seeds). M7 uses a bite-based criterion, because wolves rarely kill. M8 is not clearly met at 30 humans: p99 tick time is above 25 ms on the measuring machine, and lowering it is a separate performance task. The population cap stays 30. About 15% of `normal` seeds stay at 2 generations. The owner's manual check M9 passed and tag `v2.2` was made at `ab655c5` (D-090).

## Cross-theme constraints

| # | Constraint | Source |
|---|---|---|
| X1 | Simulation stays independent of Phaser and React. Same seed + same config (+ same commands) = same world. | AGENTS.md, ARCHITECTURE goal 2 |
| X2 | Decisions read only `DecisionInput` (self, percepts, memory, config). | V2_KNOWLEDGE_TRANSFER R5 |
| X3 | `SAVE_SCHEMA` rises with every `WorldState` change. Old saves are upgraded, not dropped. Currently 21 on `main` (`SAVE_SCHEMA` in `src/app/saveGame.ts`); each theme raised it. | D-050, D-053, D-057, D-073, D-075 |
| X4 | Golden hashes (`tests/simulation/golden.test.ts`) stay unchanged unless a decision says otherwise. New keys are left out of the hash while the feature is off. | D-053 |
| X5 | Balance harness (`npm run balance`, 20 seeds x 10 000 ticks) is re-run on a clean tree after each theme. | D-049, D-056 |
| X6 | Themes are independent milestones. One theme does not start before the previous one is verified and tagged. | D-051 |
| X7 | No death, except in New Game worlds with population on (v2.2, D-081 amends D-008). | D-008, D-081 |

## Acceptance

A theme is accepted when:

1. Its design is approved by the owner, with answers to its open questions.
2. Typecheck, lint, unit tests and build pass.
3. Its own metrics pass. The thresholds are in the theme design (v2.0: section 11.1, v2.1: section 13).
4. Cross-theme constraints X1 to X5 hold.
5. Docs are updated: decision log, `PROGRESS.md`, `TASKS.md`, ARCHITECTURE, MODULES, TESTING.
6. The owner approves the result. A tag is made only on the owner's word.

## Excluded from V2 unless approved

Technology discovery, economy, institutions, communities, cultural evolution, historical records, multiple worlds, LLM-driven inhabitants, VR or 3D. These stay in `docs/vision/VISION.md` as later directions. V1 exclusions that no V2 theme names stay excluded.
