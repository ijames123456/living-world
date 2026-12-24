/**
 * Which picture a deer or a wolf shows. Rendering only: grazing and looking about are dressing for
 * an animal that stands, and nothing here affects the simulation.
 */
import { ACTION_FRAMES, type AnimalKind } from './animalPixels'
import { strideFrame } from './animations'
import { stretchAt } from './idleLoop'

/** One stretch of the idle loop: its frames alternate every `frameMs` for `ms`. */
interface Spell {
  readonly ms: number
  readonly frames: readonly number[]
  readonly frameMs?: number
}

const { deer, wolf } = ACTION_FRAMES

/** What a standing animal does, over and over, in real time whatever the simulation speed. */
const IDLE: Readonly<Record<AnimalKind, readonly Spell[]>> = {
  deer: [
    { ms: 2500, frames: [0] },
    { ms: 3600, frames: [deer.graze, deer.chew], frameMs: 450 },
    { ms: 1000, frames: [0] },
    { ms: 1600, frames: [deer.alert] },
    { ms: 2700, frames: [deer.graze, deer.chew], frameMs: 450 },
    { ms: 1500, frames: [deer.lookBack] },
  ],
  wolf: [
    { ms: 3000, frames: [0] },
    { ms: 2000, frames: [wolf.alert] },
    { ms: 1500, frames: [0] },
    { ms: 2500, frames: [wolf.sniff] },
  ],
}

/** How long a wolf gathers itself, and how long the whole pounce lasts, in real time. */
const CROUCH_MS = 180
export const POUNCE_MS = 500

export interface CreatureState {
  readonly id: string
  readonly moving: boolean
  /** True while the simulation has the animal lying asleep (D-113). */
  readonly asleep?: boolean
  /** How far between the last and the current tick the picture is, from 0 to 1. */
  readonly alpha: number
  readonly nowMs: number
  /** When the wolf last bit, on the same clock as `nowMs`. */
  readonly bitAtMs?: number
}

/**
 * Picks the picture of a standing animal.
 *
 * @param kind - Which animal.
 * @param id - The creature id.
 * @param nowMs - The time.
 * @returns The frame.
 */
function idleFrame(kind: AnimalKind, id: string, nowMs: number): number {
  const { stretch, sinceMs } = stretchAt(IDLE[kind], id, nowMs)
  const { frames, frameMs = stretch.ms } = stretch
  return frames[Math.floor(sinceMs / frameMs) % frames.length]!
}

/**
 * Picks the picture to show: a pounce wins over walking, walking over sleeping, and sleeping over idling.
 *
 * @param kind - Which animal.
 * @param state - What it is doing now.
 * @returns The frame of its sheet.
 */
export function creatureFrame(kind: AnimalKind, { id, moving, asleep, alpha, nowMs, bitAtMs }: CreatureState): number {
  const sinceBite = bitAtMs === undefined ? POUNCE_MS : nowMs - bitAtMs
  if (sinceBite < POUNCE_MS) return sinceBite < CROUCH_MS ? wolf.crouch : wolf.leap
  if (moving) return strideFrame(true, alpha)
  if (asleep) return ACTION_FRAMES[kind].sleep
  return idleFrame(kind, id, nowMs)
}
