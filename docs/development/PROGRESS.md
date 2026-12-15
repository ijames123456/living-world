# Progress

## 2026-12-15

- Initialized the Git repository (branch `main`).
- Created the foundation documents.
- Drafted `docs/architecture/ARCHITECTURE.md` and the owner approved it (D-013 to D-019).
- Scaffolded the project (T-003): `npm run dev`, `build`, `typecheck`, `lint`, `test`. Typecheck, lint, build and 14 layer-rule tests passed; the page renders an empty Phaser canvas. No simulation code yet.
- Seeded RNG and world generation (T-004): 64 × 64 map with lake, shelter, food groves and spawn points, drawn on the page; `?seed=N` picks the world. Typecheck, lint, build and 23 tests passed. No humans or tick loop yet.
- Humans, needs, tick loop and time controls (T-005): three seeded humans on the map, pause and 1×/2×/4×, Human Inspector. Typecheck, lint, build and 32 tests passed. Humans do not move or act yet, so needs drain to 0.
- Perception, memory, movement and Explore (T-006a): humans discover the map on their own, paths use only remembered tiles, movement is interpolated. No survival actions yet, so needs still drain to 0.
- Survival actions (T-006b): priority rules, Utility AI, gather, eat, drink, rest and food regrowth. Typecheck, lint, build, 50 tests and a browser check passed. Long run (20 seeds × 10 000 ticks): hunger and thirst never reached 0; worst human had hunger or thirst critical 3.9% of ticks, energy 0%. Tuning and refinements: D-034, D-035.
- Known: the explorer explores only slightly more than the settler (48% and 47% of ticks).
- Known: the 50-seed water test needs more than the default 20 s test timeout, also before T-006b; it now allows 120 s.
- Known: the bundle is about 1.8 MB (481 kB gzip), mostly Phaser, so Vite warns about chunk size.
- Chores (T-011): the 50-seed water test runs as one case per seed and no longer needs a longer timeout; Phaser has its own chunk (1.5 MB, app 243 kB), so Vite still warns about that chunk. C5 also edited `tests/human/exploration.test.ts` with owner approval. Typecheck, lint, 99 tests and build passed. The new build was not checked in a browser.
- Contracts (T-007a): shared types, `config.social`, snapshot events and world status, and stub panels for Event Log and World Status. Simulation behavior unchanged (hash match, seeds 1-5). Typecheck, lint, 105 tests and build passed. The panels were not checked in a browser.
- Wave 1 (T-007b to T-010) merged: Socialize, Event Log, World Status, Inspector relationships and recent experiences (D-045). Typecheck, lint, 122 tests and build passed after the last merge. Long run before the final conversation fix (20 seeds × 10 000 ticks): worst human had hunger or thirst critical 3.9% of ticks, energy 0%, none reached 0; 1281 invitations, 778 declines, 493 conversations.
- Open for C6: declines outnumber conversations; an initiator can follow a moving partner with no time limit; the exploration test runs close to its 20 s timeout and timed out under load.
- Socialize hardening (C1b, D-046) merged after two review rounds. Typecheck, lint, 135 tests and build passed. Long run (20 seeds × 10 000 ticks): worst hunger or thirst critical 4.25% of ticks (limit 5%), none reached 0. Social need reached 0 more often than before C1b (10 366 against 6 759 human-ticks); not explained yet, C6 must check it. 1 233 invitations, 736 declines, 496 conversations.
- Known: partner choice favors the nearest humans over a farther friend; the `exploration` test can time out under load (about 21 s against the 20 s limit); tick time rose from about 0.20 to 0.24 ms.
- Wave 1b (T-014, T-015, T-016, T-018): speeds 8×/16×/32×, 256 × 256 map with 12 lakes and 48 groves, draggable camera with terrain drawn as one texture, 8-direction movement without corner cutting (D-039 to D-042, D-047). Typecheck, lint, 158 tests and build passed. 20 seeds × 10 000 ticks: worst human hunger or thirst critical 1.3%, none reached 0, average tick 1.6 ms (Node, not browser). Known: conversations are about 5 times rarer, humans rest about 50% of the time, and settlers explore more than explorers (34% and 27%); all for C6. Checked in Chrome (seed 1, with GPU): dragging, map bounds, selecting a human and 32× (149 fps, no frame over 50 ms) work.
- Interface (T-017): Tailwind, IBM Plex Sans Thai, lucide icons, full-screen map with collapsible panels (D-043). Typecheck, lint, 158 tests and build passed; panels open and close and fit at 450, 600 and 900 px heights in Chrome. Narrow (phone) screens are not supported.
