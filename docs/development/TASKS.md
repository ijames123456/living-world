# Tasks

| ID | Task | Gate | Status |
|---|---|---|---|
| T-001 | Foundation documents | YELLOW | Done, awaiting owner review |
| T-002 | Architecture design (`ARCHITECTURE.md`) | RED | Approved |
| T-003 | Project scaffold | YELLOW | Done |
| T-004 | Seeded RNG and world generation | YELLOW | Done |
| T-005 | Humans, needs, tick loop and time controls | YELLOW | Done |
| T-006a | Perception, memory, movement and Explore | YELLOW | Done |
| T-006b | Priority rules, Utility AI and survival actions | YELLOW | Done |
| T-007a | C0: shared contracts for Wave 1 | YELLOW | Done |
| T-007b | C1: Socialize | YELLOW | Done |
| T-008 | C2: Event Log | GREEN | Done |
| T-009 | C3: World Status | GREEN | Done |
| T-010 | C4: Inspector relationships and experiences | GREEN | Done |
| T-011 | C5: slow seed test and Phaser chunk | GREEN | Done |
| T-012 | C6: integration and balance | YELLOW | Done |
| T-013 | C7: V1 release | YELLOW | Done, tagged `v1.0` |
| T-014 | C8: 8×, 16×, 32× speeds | YELLOW | Done |
| T-015 | C9: 256 × 256 map | RED | Done |
| T-016 | C10: draggable camera | YELLOW | Done |
| T-017 | C11: interface redesign | YELLOW | Done |
| T-018 | C12: diagonal movement | YELLOW | Done |
| T-019 | C13: camera follow | YELLOW | Done |
| T-020 | Inspector tabs and UI fixes | GREEN | Done |
| T-021 | Save and load game (autosave, Save button, New world button) | YELLOW | Done |
| T-022 | V2.0 step T1: balance harness and baseline (D-049 numbers, M4, M5), no `src` change | GREEN | Done |
| T-023 | V2.0 step T2: data model, `Memory.heard`, config, save schema 2 with upgrade | YELLOW | Done |
| T-024 | V2.0 step T3: telling facts in conversation | YELLOW | Done |
| T-025 | V2.0 step T4: confirmation and forgetting | YELLOW | Done |
| T-026 | V2.0 step T5: Explore lure, enable the feature | YELLOW | Done |
| T-027 | V2.0 step T6: UI (Inspector, Event Log) | YELLOW | Done |
| T-028 | V2.0 step T7: balance run, tuning, docs, tag `v2.0` | YELLOW | Done (D-056, tag `v2.0` at `28f41c7`) |
| T-029 | New Game screen, IndexedDB save, file export/import (D-055) | YELLOW | Done (reviewed, merged in PRs 2 and 3) |
| T-030 | Build shelter action (planned, not started; see plan below) | RED | Plan recorded, awaiting owner approval of scope |
| T-031 | New archetype dimensions and 3 new archetypes (planned, not started; see plan below) | RED | Plan recorded, awaiting owner approval of scope |
| T-032 | Stale knowledge config in old saves, `SAVE_SCHEMA` 3 (D-057) | GREEN | Done, merged (PR 4) |
| T-033 | Dev world log per world id, pruned after 24 h (D-058) | YELLOW | Done, merged (PR 8) |
| T-034 | Log what each speaker told and the `storeHeard` result (D-059) | GREEN | Done, merged (PR 10) |

### T-031 plan: archetype dimensions and new archetypes

Planned only. It changes D-027 (traits are curiosity, sociability, diligence, caution), the `Traits` type, utility weights and balance, so the owner must approve it first. The owner has not yet confirmed what "dimension" means or the proposed set; the proposal below is the default.

- New traits (0..1, same as the existing four): `courage` (how far from home), `generosity` (sharing food and facts, ties to V2 knowledge transfer), `patience` (tolerance for waiting and repeated work).
- New archetypes, 6 in total:
  - `hunter`: high diligence and courage, low sociability.
  - `caretaker`: high generosity and sociability, high caution.
  - `loner`: high curiosity, lowest sociability.
- Files: `src/simulation/engine/types.ts`, `src/simulation/human/createHumans.ts`, `src/ui/labels.ts`, `src/ui/HumanInspector.tsx`, `src/simulation/ai/utility.ts` (new traits must change behaviour), `docs/architecture/ARCHITECTURE.md`, `docs/decisions/DECISION_LOG.md` (replaces D-027), and tests that fix the archetype count (`tests/human/humans.test.ts`, balance tests).
- Risks: archetype is picked by `i % 6` and new traits use more RNG, so existing seeds give different results; survival needs re-tuning (D-047, D-049); a trait that does not affect behaviour is meaningless, so each must be wired into utility; the old explorer and settler explore shares are almost equal (48% and 47%, SPRINT_PLAN.md line 76), so the new traits should widen that gap.
- Related: T-030 may later limit who can build by archetype.

### T-030 plan: build shelter action

Planned only. Building is not in V1_SPEC and V1_SPEC excludes crafting and complex economy, so the owner must approve it as new scope first. Defaults chosen by the owner ("ตามแนะนำ"):

- Cost: time only (`workTicks`), no food or materials.
- Where: a free grass tile near the existing shelter.
- Who: every human.
- Limit: at most 5 shelters.

Steps:

1. Add `Activity.kind = 'build'` in `src/simulation/human/activity.ts`.
2. Utility score in `src/simulation/ai/utility.ts`: build when energy is low and no known shelter is near.
3. Walk to the tile, work N ticks like `gather`, then add a `Structure` through the action system.
4. Write the new shelter to memory as a `shelter` discovery so others learn it.
5. Add event `structure.built`, Thai label, Phaser rendering, tests, docs and a new decision D-0xx.

Risks: `Structure = Shelter` is the only kind; `listStructures().some(contains)` runs on every rest tick, so check performance with many structures; existing seeds give different results; balance (D-047, D-049) needs a re-run.

`MODULES.md` is in `docs/architecture/`, `TESTING.md` in `docs/development/`.
