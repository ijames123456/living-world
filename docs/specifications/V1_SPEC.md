# V1 Specification

V1 is a small, functional autonomous life simulation that lays the foundation for civilization simulation. IDs such as D-007 refer to `docs/decisions/DECISION_LOG.md`.

## World

- One world, fantasy forest, 2D top-down pixel art, 256 × 256 tiles (D-039).
- Hybrid procedural generation: major structures defined by hand, environmental details generated.
- Connectivity and reachability validation.
- Placeholder art until real assets exist (D-012).

## Population

Three humans: Explorer, Settler, Social. Each has identity, name, appearance, personality, needs, memory, knowledge, perception, relationships and current activity.

Personality is a predefined archetype plus randomized secondary traits. Character generation is seed-based and reproducible.

## Needs

Hunger, Thirst, Energy, Social. Needs influence decisions.

At critical Hunger or Thirst, Energy drains faster and movement slows. V1 has no death (D-008).

## Resources

Food, Water, Shelter. Each has real simulation state and consequences.

- Food can be depleted and regrows over time (D-010).
- Water does not run out (D-010).
- Shelter is a pre-placed structure; resting inside restores Energy faster (D-009).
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

Single page: World View, Human Inspector, World Status, Event Log, Time Controls. The Creator only observes and inspects in V1.

## Persistence

No save/load. The same seed recreates the world. Simulation state must stay serializable (D-011).

## Excluded unless approved (deferred, not abandoned)

Reproduction, population growth, generations, advanced civilization, culture, science and technology, complex economy, crafting, multiple worlds, multiverse, VR or 3D, LLM-driven inhabitants, complex knowledge transfer, full persistent world simulation.

## Open items (settle in architecture or balancing)

- Need rates, critical thresholds and movement speed.
- Inventory size and food regrowth rate.
- Vision radius.
- Which environmental conditions affect decisions.
