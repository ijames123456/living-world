# Decision Log

Only the Product Owner can change a confirmed decision. Add new entries; do not rewrite old ones.

| ID | Date | Decision |
|---|---|---|
| D-001 | 2026-12-15 | Civilization model: Artificial Civilization Simulation, focused on civilizations emerging from autonomous inhabitants. |
| D-002 | 2026-12-15 | Hybrid Evolution: the world gives systems, conditions and constraints; inhabitants decide their own development. No mandatory progression or timeline; civilizations may diverge, discover, stagnate, regress or collapse. |
| D-003 | 2026-12-15 | Unrestricted Origins: the Creator can start with one individual, independent groups, existing societies or civilizations, or custom conditions. Worlds need not share origins. |
| D-004 | 2026-12-15 | God-like Creator: may observe, inspect internal states, change rules, create, modify or remove inhabitants, change the environment and intervene. Inhabitants are not necessarily aware of the Creator. Long-term capability; V1 only observes. |
| D-005 | 2026-12-15 | Supervised Development: Claude Code engineers, the owner approves important plans first. ChatGPT may act as independent architecture and product advisor. AI plans are not automatically approved. |
| D-006 | 2026-12-15 | Stack: React, TypeScript, Vite, Phaser, Vitest. |
| D-007 | 2026-12-15 | Gathered food goes into a small inventory. Adds an `Eat` action to the V1 action list. |
| D-008 | 2026-12-15 | No death in V1. Critical Hunger or Thirst drains Energy faster and slows movement. |
| D-009 | 2026-12-15 | Shelter is a pre-placed structure; `Rest` inside it restores Energy faster. |
| D-010 | 2026-12-15 | Food depletes and regrows over time; water does not run out. |
| D-011 | 2026-12-15 | No save/load in V1. Worlds are recreated from a seed; state stays serializable. |
| D-012 | 2026-12-15 | Use placeholder art in early V1. |
| D-013 | 2026-12-15 | Layers `shared`, `simulation`, `rendering`, `ui`, `app` with the import rules of `ARCHITECTURE.md` section 2, enforced by ESLint. |
| D-014 | 2026-12-15 | `tick` mutates `WorldState` in place; state stays serializable. |
| D-015 | 2026-12-15 | Own seeded PRNG with its state in `WorldState`; no `Math.random` in simulation. |
| D-016 | 2026-12-15 | Decision code receives `DecisionInput`, never `WorldState`. |
| D-017 | 2026-12-15 | 2× and 4× run more ticks per real second; 1 tick is always 1 simulated minute. |
| D-018 | 2026-12-15 | Fixed system order per tick; humans processed in sorted id order. |
| D-019 | 2026-12-15 | Dependencies limited to the list in `ARCHITECTURE.md` section 8; anything else needs approval. |
| D-020 | 2026-12-15 | TypeScript pinned to `~6.0.3` until `typescript-eslint` supports 7. |
| D-021 | 2026-12-15 | Use Phaser 4. |
| D-022 | 2026-12-15 | Add `@types/react` and `@types/react-dom` to the D-019 dependency list. |
| D-023 | 2026-12-15 | Only grass is passable; trees, rock and water are not. Drinking happens from a tile next to water. |
| D-024 | 2026-12-15 | Default world: one lake, four food groves of 3 to 5 bushes, one shelter. All values are configurable. |
| D-025 | 2026-12-15 | The three humans start near the shelter. |
| D-026 | 2026-12-15 | Needs run from 100 (satisfied) to 0. Simulated hours from full to empty: thirst 16, energy 20, hunger 24, social 32. Critical below 20. |
| D-027 | 2026-12-15 | Traits are curiosity, sociability, diligence and caution: archetype base value plus seeded variation of up to 0.15. |
| D-028 | 2026-12-15 | UI labels are in Thai; character names are in English. |
| D-029 | 2026-12-15 | While hunger or thirst is critical, energy drains 1.5× faster and movement speed is 0.5×. Details D-008. |
| D-030 | 2026-12-15 | T-006 is split into 006a (perception, memory, movement, Explore) and 006b (priority rules, Utility AI, survival actions), with approval between. |
| D-031 | 2026-12-15 | Humans start knowing only what they see; water and food must be discovered. |
| D-032 | 2026-12-15 | Until Socialize exists (T-007), the social need drains with no action and no effect. |
| D-033 | 2026-12-15 | Balance defaults, adjustable after observation: vision radius 6, 1 tile per tick, drink +10 per tick, gather 1 unit per 3 ticks, inventory 5, 1 food = +30 hunger, rest +0.25 per tick in shelter and +0.15 outside, food regrows 1 unit per bush per 6 hours. |
| D-034 | 2026-12-15 | T-006b tuning, confirmed by the owner: `tilesPerTick` 1 → 2 (changes D-033). At 1, humans reached 0 thirst in the long run because far water could not be walked to in time. |
| D-035 | 2026-12-15 | T-006b refinements, confirmed by the owner: a started drink or eat is not interrupted; a priority activity is kept while its need is still critical; a bush seen empty on the way ends the trip; once nothing is left to discover, humans roam within 15 tiles of home. |
| D-036 | 2026-12-15 | In V1 the "environment" decision factor means distance, terrain and resource state only. No weather and no day and night. |
| D-037 | 2026-12-15 | The rest of V1 follows `docs/development/SPRINT_PLAN.md`: cards C0 to C7 (T-007 to T-013), with parallel git worktrees in Wave 1. |
| D-038 | 2026-12-15 | C0 contracts, approved by the owner: initial `config.social` values (tuned in C1 and C6); all five social event types; visible stub panels; Wave 1 ownership changes as listed in `SPRINT_PLAN.md`. C5 also owned `tests/human/exploration.test.ts`. |
| D-039 | 2026-12-15 | The map is 256 × 256 tiles, with more lakes and food groves to match. Replaces the 64 × 64 size in `V1_SPEC.md`. |
| D-040 | 2026-12-15 | Time controls are 1×, 2×, 4×, 8×, 16× and 32×. Extends D-017. |
| D-041 | 2026-12-15 | The World View is a viewport that the owner pans by holding the mouse button and dragging. |
| D-042 | 2026-12-15 | Humans move in 8 directions. A diagonal step needs both adjacent orthogonal tiles passable and costs the same as a straight step. Drinking still needs water directly above, below, left or right. |
| D-043 | 2026-12-15 | Add `tailwindcss`, `@tailwindcss/vite`, `lucide-react` and IBM Plex Sans Thai from `@fontsource` to the D-019 dependency list. Information panels can be opened and closed. |
| D-044 | 2026-12-15 | Cards C8 to C12 (T-014 to T-018) in `SPRINT_PLAN.md` are approved, and run before C6. |
| D-045 | 2026-12-15 | Socialize (C1), approved by the owner: ends D-032; social is scored by Utility AI only, with no priority rule; `config.social` adds `acceptAbove` 0.4 and `answerNoise` 0.1; an unanswered invitation times out and is not a decline; a decline does not change affinity. C1 also owned `tests/human/relationships.test.ts` and one condition in `tests/human/survival.test.ts` (a socialize or converse target is a remembered human). |
| D-046 | 2026-12-15 | Socialize hardening (C1b), approved by the owner: `config.social` adds `maxChaseTicks` 30, `maxCandidates` 3 and `maxRouteSearches` 6; affinity noise is scaled by the share of the conversation that took place; a decline is held in a transient per-tick record (`engine/systems/answers.ts`, not in `WorldState`) and written in the action phase; the decliner does not pick the same initiator in that tick; partner choice is bounded by distance, so a nearer reachable stranger can rank ahead of a farther friend. |
| D-047 | 2026-12-15 | C9, approved by the owner: 12 lakes (2 within 14 to 24 tiles of the shelter) and 48 food groves (4 within 28 tiles); Utility AI leaves for water or food in time before a need turns critical and does not start a long rest first; humans search near home until a drinking spot is known. Survival tests use fewer seeds; the archetype test checks distance from home. |
| D-048 | 2026-12-15 | Camera follow (C13, T-019), approved by the owner: a button in the Human Inspector makes the camera stay on the selected human. Dragging the view or clearing the selection stops it; selecting another human keeps it on. The state lives in `SimulationStore`, not in `WorldState`. |
| D-049 | 2026-12-15 | Integration and balance (C6, T-012), approved by the owner: fixes 1 to 3 only; fix 4 (`BUSY_PENALTY`) and fix 5 (partner-choice scoring) are excluded. (1) Home range by curiosity: once water is known, Explore ignores frontiers farther than `roamRadius + homeRangePerCuriosity * curiosity^2` from home (`config.ai.homeRangePerCuriosity` 250); with none in range the human roams near home (D-035). D-047 is kept: the range applies only after water is known. (2) Lonely home: when social is below `seekBelow`, no partner is in view and home is farther than `roamRadius`, Utility AI may walk the human home as a roam Explore, scored `urgency(social) * (0.5 + sociability) * config.social.lonelyHomeWeight - travel` (weight 1.2); priority rules stay above it (D-045). (3) `restOutsidePerTick` 0.15 to 0.2. Measured in the repository (20 seeds x 10000 ticks, same as the prototype): conversations 93 to 430 (declines 6 to 315), social at 0 from 67% to 10% of human-ticks, worst hunger or thirst critical share 1.26% to 0.82%, settler rest in shelter 0.3% to 22%, explore-seek explorer/settler 27/36 to 38/7, mean distance from home explorer/settler 78/77 to 68/12 tiles. The archetype test in `tests/human/survival.test.ts` checks margins instead of a bare `explorer.away > settler.away`. |
| D-050 | 2026-12-15 | Save and load (T-021), requested by the owner: the whole `WorldState` is stored as JSON in `localStorage` key `living-world:save:v1`; autosave every 5 s and on page hide, plus a manual Save button and a New world button. On load, `config` is replaced by `DEFAULT_CONFIG` so tuning applies to old saves; a save with a different `mapSize`, a wrong `version` or invalid shape is ignored. `?seed=N` skips the save and turns autosave off. The file carries `SAVE_SCHEMA` (raise it when `WorldState` changes) and a loaded world must run 3 ticks and build a snapshot on a copy, otherwise the save is dropped. UI state (speed, event log, camera, selection) is not saved. |
| D-052 | 2026-12-15 | Fewer declines (fix 4 of C6), approved by the owner: the answer-score penalty for a human who is gathering, resting or seeking while exploring becomes `config.social.busyPenalty` and drops from 0.2 to 0.1. Measured, 20 seeds × 10 000 ticks: declines 315 → 271, conversations 430 → 435, worst hunger or thirst critical 0.82% → 0.42%, social 0 10.2% → 10.3%. At 0.0 declines would be 233. About 77% of declines still come from resting humans; treating a resting human as occupied would change D-045 and is not done. Partner-choice scoring (fix 5) stays as in D-046. |
