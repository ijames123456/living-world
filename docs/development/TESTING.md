# Testing

Vitest, Node environment. 18 files, 173 tests, about 90 s for the full run (2026-12-15).

## Commands

| Command | Runs |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, including the layer import rules |
| `npm test` | all tests (`vitest run`) |
| `npm run build` | typecheck, then the Vite build |

Before a milestone: all four, then a browser check (`npm run dev`, speed 32×, select a human, drag the map, Save and New world). While `npm run dev` runs, each world writes `.logs/worlds/<worldId>.jsonl` (D-058): events, a daily summary, and a header with the knowledge config. The agent can read these instead of simulating. Logs unchanged for 24 h are deleted.

## Test files

| File | What it proves |
|---|---|
| `tests/architecture/layers.test.ts` | `simulation` and `shared` import no Phaser, React or DOM; layer rules hold. |
| `tests/simulation/rng.test.ts` | Seeded PRNG repeats, serializes and derives sub-seeds. |
| `tests/simulation/grid.test.ts` | 8-direction movement without corner cutting (D-042). |
| `tests/simulation/clock.test.ts` | Ticks per second at 1× to 32×, pause, burst cap, `alpha`. |
| `tests/simulation/tick.test.ts` | Determinism over 2 000 ticks, also after a JSON round trip; need drain; critical status. |
| `tests/simulation/worldStatus.test.ts` | World totals are read-only and correct. |
| `tests/world/generation.test.ts` | Same seed gives the same world; 200 seeds are valid and reachable; path carving. |
| `tests/world/trees.test.ts` | Wood trees: count, free reachable grass, near home, forest edge, own ids, no change to map, humans or RNG, regrowth (D-061). |
| `tests/human/humans.test.ts` | Humans are reproducible from the seed; one of each archetype. |
| `tests/human/exploration.test.ts` | Vision radius, no world access in decisions, walking only on remembered tiles, discovery events. |
| `tests/human/search.test.ts` | `ai/search` finds the same paths as `grid.ts`. |
| `tests/human/planning.test.ts` | Leaves for far water early; does not leave while thirst is high. |
| `tests/human/survival.test.ts` | Priority rules, gather, eat, regrowth, knowledge boundary, long runs, archetype distance from home. |
| `tests/human/homeRange.test.ts` | Home range by curiosity and walking home when lonely (D-049). |
| `tests/human/wood.test.ts` | Gather wood rate, carry limit, give up at an empty tree, trees remembered without discovery, `gatherWoodPlan`, no human gathers wood in the default 3-human world (D-061). |
| `tests/human/build.test.ts` | Build sites (fit, order, determinism), building (work ticks, wood spent, memory, others learn by seeing, refused without wood, at `maxShelters`, on overlap), capacity 3 in id order, turned away rests outside, full memory kept, plans (`restPlan`, `buildAnchors`, `buildPlan`), crowded run: same seed same result, at most `maxShelters`, no overlap (D-062); failed build writes `buildFailedTick` and `blockedSites`, retry cooldown, blocked site skipped, old memory without the fields, `validateConfig` rejects wood capacity below build cost. |
| `tests/human/relationships.test.ts` | New meetings start neutral; relationship fields persist. |
| `tests/social/socialize.test.ts` | Invitation, decline, chase limit, conversation, interruption by critical needs, whole-sim social behavior. |
| `tests/app/store.test.ts` | Event buffer, selection and follow, snapshot content. |
| `tests/app/saveGame.test.ts` | A saved world continues identically; corrupt, wrong-version and wrong-size saves are dropped; throwing storage; schema 3 saves get trees and `inventory.wood` (D-061); built shelters and full memory round trip, schema 4 saves get the build config (D-062). |
| `tests/simulation/golden.test.ts` | Hashes of seeded runs: V1 behaviour with knowledge off, and the default world (wood left out of the hash, D-061; retaken for D-062 with behaviour unchanged). |
| `tests/rendering/dragTracker.test.ts` | Drag against click. |

## Balance runs

`tests/balance/` holds the balance harness (20 seeds × 10 000 ticks, about 5 minutes). It is not part of `npm test`: the file is `tests/balance/knowledge.balance.ts`, run by `npm run balance` (config `vitest.balance.config.ts`). To save the numbers, set `BALANCE_OUT=file.json` (PowerShell: `$env:BALANCE_OUT='file.json'; npm run balance`; bash: `BALANCE_OUT=file.json npm run balance`). It is manual: no CI job runs it; add `BALANCE_OFF=1` for the V1 baseline (`knowledge.enabled` false). The balance run also checks M1 to M7 of `V2_KNOWLEDGE_TRANSFER.md` section 11.1 for the knowledge-on run. The checks in `survival.test.ts` and `socialize.test.ts` are the fast subset.

## Known limitations

- Slowest cases (full run): long run 61 s of a 600 s limit; knowledge boundary 33 s of 120 s; socialize whole-sim 33 s of 120 s.
- Three cases with the 20 s default limit use 58 to 69% of it under full-suite load (about 40% alone): `relationships` first meeting, `tick` determinism, `exploration` walks-only. They can time out on a heavily loaded machine.
- Rendering, React panels and the Save, New world and Follow buttons have no automated test. They are checked by hand in a browser.
- The build warns that the Phaser chunk is over 500 kB.
