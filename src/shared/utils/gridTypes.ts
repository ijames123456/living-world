export interface TilePos {
  x: number
  y: number
}

export interface GridSize {
  width: number
  height: number
  /**
   * The edges join (D-075): stepping off one side comes back on the opposite side, and every
   * distance is the shortest way round. Absent or false: the map has hard edges.
   */
  wrap?: boolean
}
