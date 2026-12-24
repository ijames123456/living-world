import { COMMUNITIES_CONFIG, DEFAULT_CONFIG, NEW_GAME_POPULATION, NEW_GAME_SHELTER_ACCESS, REST_CONFIG, TRAIT_DRIFT_CONFIG, WOLF_CONFIG, type SimConfig } from '../simulation/engine/config'

/** What the Creator chooses before a world is made. Everything else stays at `DEFAULT_CONFIG`. */
export interface NewGameOptions {
  seed: number
  humanCount: number
  lakeCount: number
  groveCount: number
  foodRegrowTicks: number
}

export interface OptionRange {
  min: number
  max: number
  step: number
}

export const OPTION_RANGES: Record<Exclude<keyof NewGameOptions, 'seed'>, OptionRange> = {
  humanCount: { min: 1, max: 50, step: 1 },
  lakeCount: { min: 4, max: 16, step: 1 },
  groveCount: { min: 12, max: 64, step: 1 },
  foodRegrowTicks: { min: 180, max: 720, step: 60 },
}

export const MAX_SEED = 999_999

export const DEFAULT_OPTIONS: NewGameOptions = {
  seed: 1,
  // One of each archetype (D-064). `DEFAULT_CONFIG` keeps 3 so seeded test worlds do not change.
  humanCount: 6,
  lakeCount: DEFAULT_CONFIG.lake.count,
  groveCount: DEFAULT_CONFIG.groves.count,
  foodRegrowTicks: DEFAULT_CONFIG.foodRegrowTicks,
}

export type PresetId = 'easy' | 'normal' | 'hard'

/** Difficulty presets: how scarce water and food are. They do not change the seed or the humans. */
export const PRESETS: Record<PresetId, Pick<NewGameOptions, 'lakeCount' | 'groveCount' | 'foodRegrowTicks'>> = {
  easy: { lakeCount: 16, groveCount: 64, foodRegrowTicks: 180 },
  normal: {
    lakeCount: DEFAULT_OPTIONS.lakeCount,
    groveCount: DEFAULT_OPTIONS.groveCount,
    foodRegrowTicks: DEFAULT_OPTIONS.foodRegrowTicks,
  },
  hard: { lakeCount: 6, groveCount: 24, foodRegrowTicks: 720 },
}

/**
 * The preset the options match exactly, or null when they have been tuned by hand.
 *
 * @param options - The options to compare with each preset.
 * @returns The matching preset id, or null.
 */
export function matchingPreset(options: NewGameOptions): PresetId | null {
  for (const id of Object.keys(PRESETS) as PresetId[]) {
    const preset = PRESETS[id]
    if (
      preset.lakeCount === options.lakeCount &&
      preset.groveCount === options.groveCount &&
      preset.foodRegrowTicks === options.foodRegrowTicks
    ) {
      return id
    }
  }
  return null
}

/**
 * Forces a value into an option range, snapped to its step.
 *
 * @param value - The raw value; anything that is not a finite number uses the fallback.
 * @param range - The minimum, maximum and step of the option.
 * @param fallback - The value to use when `value` is unusable.
 * @returns A number inside the range, on a step.
 */
function clamp(value: unknown, range: OptionRange, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  const stepped = Math.round((n - range.min) / range.step) * range.step + range.min
  return Math.min(range.max, Math.max(range.min, stepped))
}

/**
 * Always returns usable options: bad or missing values fall back to the defaults, others are clamped.
 *
 * @param input - The raw options, possibly partial or of the wrong type.
 * @returns A complete set of usable options.
 */
export function normalizeOptions(input: Partial<Record<keyof NewGameOptions, unknown>>): NewGameOptions {
  const seed = typeof input.seed === 'number' && Number.isFinite(input.seed) ? Math.trunc(input.seed) : DEFAULT_OPTIONS.seed
  return {
    seed: Math.min(MAX_SEED, Math.max(1, seed)),
    humanCount: clamp(input.humanCount, OPTION_RANGES.humanCount, DEFAULT_OPTIONS.humanCount),
    lakeCount: clamp(input.lakeCount, OPTION_RANGES.lakeCount, DEFAULT_OPTIONS.lakeCount),
    groveCount: clamp(input.groveCount, OPTION_RANGES.groveCount, DEFAULT_OPTIONS.groveCount),
    foodRegrowTicks: clamp(input.foodRegrowTicks, OPTION_RANGES.foodRegrowTicks, DEFAULT_OPTIONS.foodRegrowTicks),
  }
}

/**
 * A full config from the options. The result is a fresh copy. A New Game world has no
 * starting shelter: humans spawn anywhere and build their own (T-030c, D-063), and share
 * food with the hungry (D-069) and hunt the deer (D-071). Its edges join (D-075). Shelters are
 * solid and each work tile takes one human (D-080). Food bushes are solid (D-082).
 * Humans have a sex and an age (D-081), up to 50 alive (D-111). Wolves roam and bite humans resting outdoors (T-043 C4);
 * the C4a build flag `ai.buildWithoutReachableShelter` stays off, only a bitten human builds.
 * Experience shifts traits (D-091). Deer and wolves lie down part of the time (D-113).
 * Humans form groups and pass heard facts on within them; settling stays off (D-112, D-115).
 *
 * @param options - The New Game options.
 * @returns The config for the new world.
 */
export function toSimConfig(options: NewGameOptions): SimConfig {
  const config = structuredClone(DEFAULT_CONFIG)
  config.humanCount = options.humanCount
  config.lake.count = options.lakeCount
  config.groves.count = options.groveCount
  config.foodRegrowTicks = options.foodRegrowTicks
  config.startingShelter = false
  config.social.sharing.enabled = true
  config.animals.enabled = true
  config.animals.rest = structuredClone(REST_CONFIG)
  config.wrap = true
  config.solidShelters = true
  config.solidBushes = true
  config.exclusiveSpots = true
  config.population = structuredClone(NEW_GAME_POPULATION)
  config.wolves = { ...structuredClone(WOLF_CONFIG), rest: structuredClone(REST_CONFIG) }
  config.shelterAccess = structuredClone(NEW_GAME_SHELTER_ACCESS)
  config.traitDrift = structuredClone(TRAIT_DRIFT_CONFIG)
  config.communities = structuredClone(COMMUNITIES_CONFIG)
  return config
}

/**
 * Picks a new world seed.
 *
 * @param random - A source of numbers in [0, 1), `Math.random` by default.
 * @returns A whole number from 1 up to the largest allowed seed.
 */
export function randomSeed(random: () => number = Math.random): number {
  return 1 + Math.floor(random() * MAX_SEED)
}
