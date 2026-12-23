import type { PixelGrid } from './pixelGrid'

/** Small pictures over a human's head that say what it is doing. */
export const ICONS = {
  drop: ['...o...', '..olo..', '.olwwo.', 'olwwwwo', 'owwwwwo', '.owwwo.', '..ooo..'],
  berry: ['....oo.', '...o...', '.oo.oo.', 'orrorro', 'orrorro', '.oo.oo.', '.......'],
  bite: ['...o...', '.oooo..', 'orrro..', 'orro...', 'orrro..', '.orrro.', '..ooo..'],
  axe: ['..ooo..', '.oggho.', 'ogggho.', '.ooohho', '....ohh', '.....oh', '.......'],
  hammer: ['.ooooo.', 'oggggdo', 'oggggdo', '.oohoo.', '..oho..', '..oho..', '..ooo..'],
  spear: ['.....oo', '....ogo', '...ohoo', '..oho..', '.oho...', 'oho....', 'oo.....'],
  zSmall: ['.......', '.......', '.eeee..', '...e...', '..e....', '.eeee..', '.......'],
  zBig: ['eeeeee.', '....e..', '...e...', '..e....', '.e.....', 'eeeeee.', '.......'],
  ask: ['.ooooo.', 'oeedeeo', 'oeedeeo', 'oeeeeeo', 'oeedeeo', '.ooooo.', '..o....'],
  talk: ['.ooooo.', 'oeeeeeo', 'oeeeeeo', 'odedede', 'oeeeeeo', '.ooooo.', '..o....'],
  talkQuiet: ['.ooooo.', 'oeeeeeo', 'oeeeeeo', 'oeeeeeo', 'oeeeeeo', '.ooooo.', '..o....'],
  give: ['..ooo..', '.oyyyo.', '.oyyyo.', '..ooo..', 'o.....o', 'ossssso', '.ooooo.'],
} as const satisfies Readonly<Record<string, PixelGrid>>

export type IconName = keyof typeof ICONS
