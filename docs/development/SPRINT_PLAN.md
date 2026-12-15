# Sprint Plan

Status: **Approved** by the owner on 2026-12-15. Each YELLOW card still needs its own plan approved before implementation.

## Sprints

| Sprint | Version | Goal | Status |
|---|---|---|---|
| S0 | pre-V1 | Foundation, architecture, world, humans, survival (T-001 to T-006b) | Done |
| S1 | V1.0 | Everything left in `V1_SPEC.md`: social interaction, Event Log, World Status, release checks | Approved |
| S2 | V2.0 | Not defined yet | Needs an owner decision |

## S1: finish V1

```text
Wave 0 (serial)     C0 Contracts
                     |
Wave 1 (parallel)   C1 Socialize   C2 Event Log   C3 World Status   C4 Inspector   C5 Chores
                     |
Wave 2 (serial)     C6 Integration and balance, then C7 V1 release
```

| Card | Task | Gate | Model | Depends on |
|---|---|---|---|---|
| C0 | T-007a | YELLOW | Opus | none |
| C1 | T-007b | YELLOW | Opus | C0 |
| C2 | T-008 | GREEN | Sonnet | C0 |
| C3 | T-009 | GREEN | Sonnet | C0 |
| C4 | T-010 | GREEN | Sonnet | C0 |
| C5 | T-011 | GREEN | Sonnet | none |
| C6 | T-012 | YELLOW | Opus | C1 to C5 merged |
| C7 | T-013 | YELLOW | Sonnet | C6 |

### C0: Contracts

Fixes every shared interface first, so that Wave 1 cards do not edit the same files.

- Types: `socialize` and `converse` activity kinds, social event types, relationship fields in `Memory.humans` (`affinity`, `familiarity`, `lastInteractionTick`), `config.social`.
- Store: collect the events returned by `tick` into a capped buffer; add `events`, `worldStatus` and per-human `relationships` to `Snapshot`.
- Stubs: `ui/EventLog.tsx`, `ui/WorldStatus.tsx`, `simulation/worldStatus.ts`, mounted in `App.tsx`.
- Done when: typecheck, lint, test and build pass, and behavior is unchanged.

### C1: Socialize

- Owns: `simulation/social/`, `simulation/ai/`, `simulation/engine/systems/`, `simulation/memory/`, `simulation/human/`, `simulation/perception/`, the `social` block of `simulation/engine/config.ts`, `tests/social/`.
- Scope: `ARCHITECTURE.md` section 4.7. Initiate, walk over, accept or decline, converse, change affinity, emit events. Ends D-032.
- Done when: a conversation raises the social need and changes affinity for both humans; a decline is possible; decisions use only percepts and memory; the determinism test passes.

### C2: Event Log

- Owns: `ui/EventLog.tsx`, `ui/eventLog.css`.
- Done when: every event type has a Thai label (D-028), newest first, with time and names.

### C3: World Status

- Owns: `ui/WorldStatus.tsx`, `ui/worldStatus.css`, `simulation/worldStatus.ts` and its test `tests/simulation/worldStatus.test.ts`.
- Done when: day and time, population, food left on the map and empty bushes are shown.

### C4: Inspector

- Owns: `ui/HumanInspector.tsx`, `ui/humanInspector.css`.
- Done when: relationships and recent experiences are shown in Thai. Real relationship values appear after C1 is merged.

### C5: Chores

- Owns: `vite.config.ts`, `tests/world/`.
- Scope: make the slow seed test stable; split Phaser into its own chunk if no new dependency is needed.

### C6: Integration and balance

Long run over 20 seeds × 10 000 ticks with social behavior on. Tune survival against social time. Check that the three archetypes behave visibly differently (today explorer and settler explore 48% and 47% of ticks). Balance changes go to the owner.

### C7: V1 release

Walk through `V1_SPEC.md` item by item, write `MODULES.md` and `TESTING.md`, do a browser check, then tag `v1.0` after the owner authorizes it.

## Parallel worktree rules

1. Commit this plan and merge C0 into `main` before creating Wave 1 worktrees.
2. One card, one branch, one worktree, in a sibling folder so that lint and tests in `main` do not scan it: `git worktree add ../lw-c1 -b card/c1-socialize`, then `npm ci` inside it.
3. A card edits only the files it owns. If it needs another file, it stops and reports.
   Frozen in Wave 1 (change on `main` first): `simulation/engine/types.ts`, `app/App.tsx`, `app/app.css`, `app/store.ts`, `ui/labels.ts`, `ui/time.ts`, `simulation/selectors.ts`.
4. Cards do not edit `PROGRESS.md`, `TASKS.md` or `DECISION_LOG.md`. The integrator updates them at merge time and assigns decision IDs.
5. Merge one card at a time. After each merge run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.
6. Suggested merge order: C5, C2, C3, C4, C1.

## Risks

- C1 is the largest card and cannot be split safely: decision, action and memory change together. It sets the length of Wave 1.
- A contract gap found during Wave 1 is fixed on `main` first, then the other branches rebase.
- Social time may make survival worse; C6 exists to catch this.

## S2: V2 candidates

Everything here is excluded from V1 and is **not approved**. Cards will be written after V1.0, once the owner picks a theme.

| Theme | Why | Cost |
|---|---|---|
| Knowledge transfer in conversation (recommended) | Builds directly on Socialize; memory is already discrete facts | Low to medium |
| Creator intervention | The `Command` queue already exists | Medium |
| Population growth and generations | Needs death or aging rules and performance work | High |

## Open decisions

The V2 theme can wait until V1.0. The environment factor is settled in D-036.
