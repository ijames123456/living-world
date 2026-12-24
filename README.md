# Living World

An Artificial Civilization Simulation: a digital world where autonomous inhabitants live, decide, learn and interact. The goal is meaningful autonomy with persistent consequences, not characters that only look alive.

Status: **v3.0** is the latest tagged release. It has V1 (humans explore, remember, meet needs and talk), the three V2 themes: knowledge transfer (v2.0), Creator intervention (v2.1) and population and generations (v2.2), trait drift (v2.3), and the first V3 theme: communities (v3.0). See [docs/development/PROGRESS.md](docs/development/PROGRESS.md) for details.

What the simulation does in v3.0:

- Generates a seeded 256 × 256 world with lakes, rock, trees, food bushes and shelters. New Game worlds also add deer that roam the grass. Deer and wolves lie down to rest part of the time.
- In New Game worlds, humans form groups around those they know well, can join, leave or split them, and pass heard facts to other members. World Status lists the groups, and the Inspector shows what a human believes about their own. Worlds saved earlier stay without groups.
- Humans have hunger, thirst, energy and social needs. They choose actions with priority rules and a Utility AI, and they perceive and remember what they see.
- Actions: explore, gather food, eat, drink, rest, chop wood, build shelters (up to 5). In New Game worlds, humans also hunt deer and share food.
- Humans hold conversations, build affinity and familiarity, and pass on first-hand facts about water, food and shelter. Listeners keep these as heard facts until they see the place or it fades.
- In New Game worlds, experience slowly changes personality traits. The Inspector shows the change since birth and whom a human now acts like. Saves made before v2.3 keep fixed traits.
- Cards show at most three humans worth watching now; a click selects and follows one.
- The Event Log merges repeated rows and shows a count.
- Humans are named by letters (A to Z, then AA). Humans, animals, terrain and shelters are 32×32 art drawn in code, with walking, working, sleeping and reaction animations.
- A click on a shelter in World Status moves the camera to it.
- The Creator can place or set food, move a human, set a need or trait, and in a population world add or remove a human.
- New Game worlds add population: humans have sexes and ages, adult couples who are fond of each other and not kin can have children, humans die of old age, hunger, thirst or wolves, and wolves bite humans who rest outdoors.
- New Game worlds offer difficulty presets `easy`, `normal` and `hard`, and joined map edges (walking off one side comes back on the other).
- Speeds from 1× to 256×, camera zoom and a follow camera.
- The world autosaves every 5 s, can be saved by hand, exported and imported as a file.
- The UI is in Thai (default) and English. Switch in the game menu or the New Game dialog; the browser remembers the choice.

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

Open the URL Vite prints. Add `?seed=N` to pick the world, for example `?seed=1`. With `?seed=N` autosave is off, so a test world does not overwrite the saved one.

## Scripts

| Command | Action |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck, then build to `dist/` |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest once |
| `npm run test:quick` | Run Vitest without the `*.long.test.ts` files |
| `npm run balance` | Run the balance tests (`vitest.balance.config.ts`) |
| `npm run balance:fast` | Run `tools/balance.mjs` |

## Project layout

```text
src/app/          application entry, store, save and load, New Game dialog
src/simulation/   engine, world, human, ai, perception, memory, social
src/rendering/    Phaser scene (WorldScene) and pixel art drawn in code
src/ui/           React panels (Inspector, Event Log, World Status, Creator, side rail)
src/shared/       rng and utils
tests/            app, architecture, balance, human, rendering, simulation, social, tools, ui, world
tools/            balance script and the dev-only world log plugin
docs/             vision, architecture, specifications, decisions, development
```

## Documentation

| Topic | File |
|---|---|
| Vision and principles | [docs/vision/VISION.md](docs/vision/VISION.md) |
| V1 scope and exclusions | [docs/specifications/V1_SPEC.md](docs/specifications/V1_SPEC.md) |
| V2 scope and status | [docs/specifications/V2_SPEC.md](docs/specifications/V2_SPEC.md) |
| V3 scope and status | [docs/specifications/V3_SPEC.md](docs/specifications/V3_SPEC.md) |
| Architecture | [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) |
| Confirmed decisions | [docs/decisions/DECISION_LOG.md](docs/decisions/DECISION_LOG.md) |
| Progress and tasks | [docs/development/PROGRESS.md](docs/development/PROGRESS.md), [docs/development/TASKS.md](docs/development/TASKS.md) |
| Testing | [docs/development/TESTING.md](docs/development/TESTING.md) |
| Contributor and agent rules | [AGENTS.md](AGENTS.md) |

## Known limitations

- Narrow (phone) screens are not supported.
- Groups mostly record who a human thinks belongs with whom. In measured runs they did not change births, survival or how much humans talk, and a group home does not pull members toward it (settling is off).
- The population is capped at 50 humans (`maxPopulation`) in new worlds; a world saved earlier keeps its cap of 30. At 50, p99 tick time can be above 25 ms on the measuring machine, and longer runs and the browser are not measured.
- Group members pass heard facts to each other, but in measured runs about 1% or fewer of those second-hand facts were confirmed.
- Shelter upgrades (more capacity, bigger buildings, stone) are not built. Outdoor rest with a free bed elsewhere is not fixed; the option `ai.restShelterSteps` exists but is off.
- About 15% of `normal` seeds stay at two generations and may die out.
- Not covered by automated tests: the drawing in WorldScene (Phaser) and the click wiring of the Save, New world and Follow buttons. They are checked by hand in a browser. The pure rendering helpers (`tests/rendering`) and the markup of the Inspector, Event Log, World Status and Creator panels (`tests/ui/render.test.ts`) are tested.
- Trait drift balance is measured on the `easy`, `normal` and `hard` presets only. On `normal`, births were 92% of those with drift off.
- The Phaser chunk is over 500 kB, so Vite warns about chunk size.
