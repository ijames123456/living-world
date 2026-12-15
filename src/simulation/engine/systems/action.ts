import { move } from '../../human/movement'
import { listHumans } from '../../selectors'
import type { WorldState } from '../types'

export function actionSystem(world: WorldState): void {
  for (const human of listHumans(world)) move(human, world.config.tilesPerTick)
}
