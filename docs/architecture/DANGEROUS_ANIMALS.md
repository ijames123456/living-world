# Dangerous animals: wolves

Status: **Plan only, not approved for implementation.** No code has changed. Level: RED (new core system).

## 1. Goal

Resting outdoors should carry a risk, so that shelters are worth building. Requested by the owner: a random danger from a new dangerous animal.

## 2. Findings in the current code

| # | Finding |
|---|---|
| F1 | Rest gives 0.25 energy per tick in a shelter and 0.2 outdoors. Energy drain is about 0.083, so a shelter is about 43% faster net. |
| F2 | `buildAnchors` (`ai/targets.ts`) allows building only when the human knows no shelter, or every known shelter within reach is believed full. A human whose known shelters are all farther than `maxShelterSteps` (25) and not believed full rests outdoors and never builds. |
| F3 | How often humans rest outdoors, and why, is **not measured** yet. |
| F4 | Deer are passive and are not remembered (D-071). |

## 3. Proposed rules

| Rule | Value |
|---|---|
| Number of wolves | 6 |
| Movement | Random walk. Moves toward a human resting outdoors within 6 tiles. Uses its own random stream, so deer and `rng` do not change. |
| Target | Only humans resting outdoors. |
| Attack effect | Energy -20 (never below 5) and the rest ends. No death. |
| Shelter | Wolves cannot enter. Humans inside are safe. |
| Repeat attacks | The same human cannot be attacked again for 360 ticks. |
| Reaction | A human attacked recently walks farther than usual to reach a shelter. With none in reach, it may build one. |
| Not included | Fighting or hunting wolves, injuries, a health value. |
| Scope | New Game only. Old saves and golden hashes do not change. |

`restOutsidePerTick` stays 0.2 (D-055 raised it from 0.15). Two penalties at once would hide which one caused a change in balance.

The values are starting points and need measurement.

## 4. Relation to `v2.2` (population and generations)

The `v2.2` stub (`V2_POPULATION_GENERATIONS.md`) expects humans to age and die. It is not designed or approved.

- Until then, D-008 holds: a wolf attack never kills.
- The attack is recorded as its own event, so `v2.2` can later make it a cause of death without reworking the wolf system.
- Whether wolves can kill is decided in the `v2.2` design, not here.

## 5. Steps

1. Measure outdoor rest by cause, shelter count, survival and conversations over several seeds.
2. Change `buildAnchors` so a human with no shelter in reach can build, still bounded by `maxShelters`.
3. Add wolves to the simulation (world placement, movement system, attack, config off by default).
4. Add the reaction in `ai/`.
5. Add the event, Thai label, code-drawn pixel art (D-072) and a save schema upgrade (next free number).
6. Add tests, measure again, record a decision (next free number).

## 6. Risks

- Survival, above all on `hard` (left open by D-070), and conversation counts may get worse.
- A human with critical energy rests again at once after an attack. The repeat-attack delay must be long enough for energy to recover.
- Wolves are not part of the approved V2 themes (D-051), so the decision must say where they belong.
- `feat/creator-commands` is unmerged and may also change save schema or `tick.ts`.

## 7. Open questions

1. Build wolves before `v2.2`, without death (recommended), or together with `v2.2`?
2. Approve the rules in section 3?
