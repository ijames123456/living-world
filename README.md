# Living World

An Artificial Civilization Simulation: a digital world where autonomous inhabitants live, decide, learn and interact. The goal is meaningful autonomy with persistent consequences, not characters that only look alive.

Status: early V1. Humans explore a 256 × 256 map, remember what they perceive, meet needs (hunger, thirst, energy, social) and talk to each other. See [docs/development/PROGRESS.md](docs/development/PROGRESS.md) for details.

## Stack

React, TypeScript, Vite, Phaser, Vitest, Tailwind CSS.

- Simulation (`src/simulation`) is independent of Phaser and deterministic for a given seed.
- React (`src/ui`, `src/app`) manages the interface.
- Phaser (`src/rendering`) only draws the world. It never decides what humans do.

## Getting started

Requires Node.js and npm.

```bash
npm install
npm run dev
```

Open the URL Vite prints. Add `?seed=N` to pick the world, for example `?seed=1`.

## Scripts

| Command | Action |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck, then build to `dist/` |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest once |

## Project layout

```text
src/app/          application entry
src/simulation/   engine, world, human, ai, perception, memory, social, resources, events
src/rendering/    Phaser scenes and entities
src/ui/           React panels (Inspector, Event Log, World Status)
src/shared/       shared types and utils
tests/            simulation, world, human, social tests
docs/             vision, architecture, specifications, decisions, development
```

## Documentation

| Topic | File |
|---|---|
| Vision and principles | [docs/vision/VISION.md](docs/vision/VISION.md) |
| V1 scope and exclusions | [docs/specifications/V1_SPEC.md](docs/specifications/V1_SPEC.md) |
| Architecture | [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) |
| Confirmed decisions | [docs/decisions/DECISION_LOG.md](docs/decisions/DECISION_LOG.md) |
| Progress and tasks | [docs/development/PROGRESS.md](docs/development/PROGRESS.md), [docs/development/TASKS.md](docs/development/TASKS.md) |
| Contributor and agent rules | [AGENTS.md](AGENTS.md) |

## Known limitations

- Narrow (phone) screens are not supported.
- The Phaser chunk is about 1.5 MB, so Vite warns about chunk size.
