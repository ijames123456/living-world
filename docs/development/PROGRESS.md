# Progress

## 2026-12-15

- Initialized the Git repository (branch `main`).
- Created the foundation documents.
- Drafted `docs/architecture/ARCHITECTURE.md` and the owner approved it (D-013 to D-019).
- Scaffolded the project (T-003): `npm run dev`, `build`, `typecheck`, `lint`, `test`. Typecheck, lint, build and 14 layer-rule tests passed; the page renders an empty Phaser canvas. No simulation code yet.
- Seeded RNG and world generation (T-004): 64 × 64 map with lake, shelter, food groves and spawn points, drawn on the page; `?seed=N` picks the world. Typecheck, lint, build and 23 tests passed. No humans or tick loop yet.
- Humans, needs, tick loop and time controls (T-005): three seeded humans on the map, pause and 1×/2×/4×, Human Inspector. Typecheck, lint, build and 32 tests passed. Humans do not move or act yet, so needs drain to 0.
- Perception, memory, movement and Explore (T-006a): humans discover the map on their own, paths use only remembered tiles, movement is interpolated. No survival actions yet, so needs still drain to 0.
- Known: the bundle is about 1.8 MB (481 kB gzip), mostly Phaser, so Vite warns about chunk size.
