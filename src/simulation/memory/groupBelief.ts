import type { TilePos } from '../../shared/utils/grid'

/** Why a human left its group: lost touch with every member, felt cold, or went to another group. */
export type GroupLeaveReason = 'lost' | 'cold' | 'moved'

/**
 * The group one human believes it belongs to (V3_COMMUNITIES.md section 3, D-104). There is no
 * global group record, so beliefs of two members may disagree.
 */
export interface GroupBelief {
  /** A name passed on by word of mouth: `<initiator id>:<tick>` of the founding. */
  id: string
  /** Tick this human founded (a split too) or joined. */
  sinceTick: number
  /** The initiator's tile at the founding (a split too): the place members settle around. */
  home: TilePos
  /**
   * Who this human believes belongs, itself left out. `tick` is when the membership was last
   * confirmed; `fromId` is set when another member said so.
   */
  members: Record<string, { tick: number; fromId?: string }>
}
