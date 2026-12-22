# V1 Specification

V1 is a small, functional autonomous life simulation that lays the foundation for civilization simulation. IDs such as D-007 refer to `docs/decisions/DECISION_LOG.md`.

## World

- One world, fantasy forest, 2D top-down pixel art, 256 × 256 tiles (D-039).
- Hybrid procedural generation: major structures defined by hand, environmental details generated.
- Connectivity and reachability validation.
- Placeholder art until real assets exist (D-012).

## Population

Three humans: Explorer, Settler, Social (V1; since D-064 there are also Hunter, Caretaker and Loner, and a New Game defaults to 6). Each has identity, name, appearance, personality, needs, memory, knowledge, perception, relationships and current activity.

Personality is a predefined archetype plus randomized secondary traits. Character generation is seed-based and reproducible.

## Needs

Hunger, Thirst, Energy, Social. Needs influence decisions.

At critical Hunger or Thirst, Energy drains faster and movement slows. V1 has no death (D-008).

## Resources

Food, Water, Shelter. Each has real simulation state and consequences.

- Food can be depleted and regrows over time (D-010).
- Water does not run out (D-010).
- Shelter is a pre-placed structure; resting inside restores Energy faster (D-009). After V1, humans can also build shelters from wood, at most 5, each holding 3 resting humans (D-062, T-030b). With the optional `shelterAccess` setting a built shelter belongs to its builder: only the builder, the builder's kin and, once all of them are dead, anyone may rest in it (D-083); a barred human can ask the family for leave, and a host who knows it well enough lets it in for good (D-084); off by default. Since T-030c a New Game world has no starting shelter and humans spawn anywhere on reachable grass (D-063); seeded test worlds made from the default config keep it.
- In a New Game world shelters are solid (D-080): their tiles cannot be walked through, a human enters only from the tile outside the south door, the roof shows how many are inside (n/max), and those inside are hidden and cannot be invited, talked to or given food. Only one human works on a tile at a time; walkers pass through. Each activity has its own animation. Older saves keep the earlier behaviour.
- Gathered food goes into a small personal inventory (D-007).

## Decisions

Priority rules handle critical needs; Utility AI handles ordinary activities. Factors: needs, personality, memory, distance, perception, environment.

Actions: Explore, Gather Food, Eat, Drink Water, Rest, Socialize.

## Memory

Personal, social and location memory. Memory must influence actual decisions.

## Perception

Vision, awareness and knowledge. Inhabitants do not automatically know the whole world.

## Social interaction

Approach another human, hold a simple conversation, change relationships. Personality and social need influence interaction.

## Time

Discrete simulation updates with continuous rendering. Pause and resume; speed 1×, 2×, 4×, 8×, 16×, 32× (D-040). Default (adjustable through approved decisions): one tick per second at 1×, one tick = one simulated minute.

## Creator interface

Single page: World View, Human Inspector, World Status, Event Log, Time Controls. The Creator only observes and inspects in V1. From V2.1 (D-078) the Creator can also place food, set a bush's food, move a human and set a need or a trait, in the Creator panel.

## Persistence

The world is saved in the browser (`localStorage`) every 5 seconds, when the page is hidden, and with the Save button; it loads on start. The New world button clears the save. `?seed=N` creates a world from that seed without loading or autosaving. Speed, event log, camera and selection are not saved (D-050, replaces D-011). Simulation state stays serializable.

## Excluded unless approved (deferred, not abandoned)

Reproduction, population growth, generations, advanced civilization, culture, science and technology, complex economy, crafting, multiple worlds, multiverse, VR or 3D, LLM-driven inhabitants, complex knowledge transfer, full persistent world simulation.

## Settled open items

Values live in `src/simulation/engine/config.ts`; reasons are in the decision log (D-026, D-033 to D-035, D-047, D-049).

- Need rates: hunger, thirst, energy and social drain from full to empty in 24, 16, 20 and 32 simulated hours. Critical below 20.
- Movement speed: 2 tiles per tick; 0.5 when starving.
- Inventory: 5 food. Food regrows 1 unit per 360 ticks.
- Vision radius: 6 tiles.
- Environment in decisions: distance, terrain and resource state only (D-036).
