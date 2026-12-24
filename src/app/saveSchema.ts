import type { WorldState } from '../simulation/engine/types'
import { packWorld } from './tileCodec'

/**
 * Raise this by one whenever the shape of `WorldState` changes (a field added,
 * removed or renamed). Older saves are then dropped instead of crashing the page, unless
 * `OLDEST_UPGRADABLE_SCHEMA` covers them and `restoreWorld` upgrades them.
 */
export const SAVE_SCHEMA = 24

/**
 * Schemas 1 to 12 are upgraded, not dropped: 1 has no `Memory.heard` (V2, D-053); 2 may hold a
 * stale knowledge config; 1 to 3 have no wood trees and no `inventory.wood` (T-030a). Schema 5
 * (T-030b) adds the build config keys, activity `build`, built shelters and
 * `Place.fullSeenTick`; a schema 4 save needs nothing but the config defaults, which
 * `mergeConfig` gives every save. Schema 6 (T-030c) adds the optional `config.startingShelter`;
 * a schema 5 save has none, which means true, so it needs nothing. Older code drops a
 * schema 6 save (one-way, D-062, D-063). Schema 7 (D-064) adds three traits; older humans get
 * the neutral 0.5, which changes nothing in how they behave. Schema 8 (D-069) adds food sharing:
 * the config default (off) is all an older save needs. Schema 9
 * (T-031c) adds animals in the same way: off by default, and `world.animals` stays absent. Schema 10
 * (T-031d) adds hunting: the config defaults are all an older save needs. Schema 11 (D-073)
 * replaces the wood trees with choppable `tree` tiles: see `upgradeToChoppableTrees`. Older
 * code drops a schema 11 save (one-way). Schema 12 (D-075) adds `config.wrap` and `map.wrap`:
 * an older save gets the config default (false), and the map always takes the config's value,
 * so an older world keeps its hard edges. Older code drops a schema 12 save (one-way). Schema 13
 * (D-078) adds `world.creator`, the log of Creator commands: see `upgradeToCreatorLog`. Older code
 * drops a schema 13 save (one-way). Schema 14
 * (D-080) adds the optional `config.solidShelters` and the `structure` tile: an older save has
 * neither, which means shelters are not solid, so it needs nothing. Older code drops a schema 14
 * save (one-way). Schema 15 (D-080, T-042 P5) adds the optional `config.exclusiveSpots`: an older
 * save has none, which means work tiles are not exclusive, so it needs nothing. Older code drops
 * a schema 15 save (one-way). Schema 16 (T-043 C0) writes `Memory.tiles` as run-length text
 * (`tileCodec.ts`): older saves hold arrays, which still load. Older code drops a schema 16 save
 * (one-way). Schema 17 (D-082) adds the optional `config.solidBushes` and the `bush` tile: an
 * older save has neither, which means bushes are walked over, so it needs nothing. Older code
 * drops a schema 17 save (one-way). Schema 18 (T-043 C1, D-081) adds the optional
 * `config.population`, `world.population` and `human.life`: an older save has none, which means
 * nobody has a sex or an age, so it needs nothing. Older code drops a schema 18 save (one-way).
 * Schema 19 (T-043 C4) adds the optional `config.wolves`, `world.wolves`, `world.wolfRng` and
 * `life.lastAttackedTick` in use: an older save has no wolf config, which means no wolves, so it
 * needs nothing and its world stays wolf-free. Older code drops a schema 19 save (one-way).
 * Schema 20 (SHELTER_ACCESS.md PR 1) adds `Shelter.builderId` and `Shelter.level` and the optional
 * `config.shelterAccess`: older shelters get `null` and 0, so they stay open to everyone, and an
 * older save has no config block, which means the feature is off. See `upgradeToShelterOwners`.
 * Older code drops a schema 20 save (one-way).
 * Schema 21 (SHELTER_ACCESS.md PR 2) adds the optional `Shelter.guestIds`, `Place.refusedTick` and
 * `Activity.askShelterId`, and the request keys in `config.shelterAccess`. An older save has none,
 * which means nobody is a guest, so it needs nothing; `mergeConfig` fills the missing config keys.
 * The bump stops schema 20 code from loading a save and silently losing every guest. Older code
 * drops a schema 21 save (one-way).
 * Schema 22 (D-091) adds the optional `config.traitDrift` and `Human.innate`: an older save has
 * neither, which means personality never changes, so it needs nothing. Older code drops a schema
 * 22 save (one-way).
 * Schema 23 (D-104) adds the optional `config.communities`, `Memory.group` and
 * `HeardFact.sourceId`: an older save has none, which means no communities, so it needs nothing.
 * Older code drops a schema 23 save (one-way).
 * Schema 24 (D-113) adds the optional `config.animals.rest` and `config.wolves.rest`: an older save
 * has neither, which means animals never lie down, so it needs nothing. Older code drops a schema
 * 24 save (one-way).
 */
export const OLDEST_UPGRADABLE_SCHEMA = 1

export interface SaveFile {
  schema: number
  /** As written by `packWorld`; a `WorldState` once `restoreWorld` has unpacked it. */
  world: WorldState
}

/**
 * Wraps a world in the current save format.
 *
 * @param world - The world to save.
 * @returns The save file with its schema number and the packed world.
 */
export function saveFile(world: WorldState) {
  return { schema: SAVE_SCHEMA, world: packWorld(world) }
}
