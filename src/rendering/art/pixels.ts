/**
 * Pixel art drawn in code, for what the Tiny Town pack lacks (D-072).
 * A grid is a list of rows; each character is a key of the palette, `.` is transparent.
 */

export { ANIMAL_FRAMES, ANIMAL_PALETTE, ANIMAL_SIZE, type AnimalKind } from './animalPixels'
export { HAIR_COLOURS, HAIR_STYLES, lookOf, type HairStyle, type Look } from './humanHair'
export { FACINGS, HUMAN_PALETTE, HUMAN_SIZE, humanGrid, WALK_FRAMES, type Facing, type Person } from './humanPixels'
export { ICONS, type IconName } from './iconPixels'
export { BAR_STEPS, barGrid, countGrid } from './labelPixels'
export { ART_SIZE, PALETTE, type PixelGrid } from './pixelGrid'
export { poseGrid, POSES, type Pose } from './posePixels'
export { TERRAIN_PALETTE, TERRAIN_SIZE } from './terrainPixels'
