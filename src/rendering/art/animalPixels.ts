/**
 * Deer and wolves, true to life and seen from the side, facing right. Painted part by part in code;
 * the renderer mirrors them to face left.
 */
import { STRIDE } from './animalLegs'
import { alertDeer, deer, grazingDeer, lookingBackDeer, sleepingDeer } from './deerPixels'
import type { PixelGrid } from './pixelGrid'
import { alertWolf, crouchingWolf, leapingWolf, sleepingWolf, sniffingWolf, wolf } from './wolfPixels'

export { ANIMAL_SIZE } from './animalLegs'

export const ANIMAL_PALETTE: Readonly<Record<string, string>> = {
  o: '#2e2230',
  y: '#ffd23f',
  Y: '#e0a82a',
  h: '#ffe588',
  f: '#fff4d6',
  t: '#7a4a35',
  k: '#565b6e',
  K: '#3d4153',
  j: '#7b8196',
  u: '#b9bdca',
  r: '#ff5a4a',
}

/** Where each action picture sits in the frames of its animal, after standing and the stride. */
export const ACTION_FRAMES = {
  deer: { graze: 5, chew: 6, alert: 7, lookBack: 8, sleep: 9 },
  wolf: { alert: 5, sniff: 6, crouch: 7, leap: 8, sleep: 9 },
} as const

/**
 * Draws the standing picture and the stride of one animal.
 *
 * @param draw - Draws the animal in a stride frame.
 * @returns The standing picture, then the frames of a stride.
 */
const walkOf = (draw: (frame: number) => PixelGrid): PixelGrid[] =>
  Array.from({ length: STRIDE + 1 }, (_, i) => draw(i - 1))

export type AnimalKind = 'deer' | 'wolf'

/** Every picture of each animal: standing, walking, then the actions in `ACTION_FRAMES` order. */
export const ANIMAL_FRAMES: Readonly<Record<AnimalKind, readonly PixelGrid[]>> = {
  deer: [...walkOf(deer), grazingDeer(0), grazingDeer(1), alertDeer(), lookingBackDeer(), sleepingDeer()],
  wolf: [...walkOf(wolf), alertWolf(), sniffingWolf(), crouchingWolf(), leapingWolf(), sleepingWolf()],
}
