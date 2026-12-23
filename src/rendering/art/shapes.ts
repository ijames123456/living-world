/**
 * Builds a pixel grid from simple shapes, for pictures too large to type row by row. A picture is
 * painted part by part; each part gets its own dark outline and lies over the parts before it.
 */
import type { PixelGrid } from './pixelGrid'

/** A point as `[x, y]`, in art pixels. */
export type Point = readonly [number, number]

const OUTLINE = 'o'
const EMPTY = '.'
const SIDES: readonly Point[] = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/** The pixels of one part, before it is outlined. */
export class Layer {
  private readonly cells: string[][]
  private readonly dy: number

  /**
   * Creates an empty layer.
   *
   * @param size - The side of the square picture.
   * @param dy - Rows every shape is moved down by.
   */
  constructor(size: number, dy: number) {
    this.cells = Array.from({ length: size }, () => new Array<string>(size).fill(EMPTY))
    this.dy = dy
  }

  /**
   * Sets single pixels. A pixel off the picture is ignored.
   *
   * @param key - The palette key.
   * @param points - The pixels.
   */
  dots(key: string, ...points: readonly Point[]): void {
    for (const [x, y] of points) {
      const row = this.cells[y + this.dy]
      if (row && x >= 0 && x < row.length) row[x] = key
    }
  }

  /**
   * Fills a rectangle, both corners included.
   *
   * @param key - The palette key.
   * @param from - The top left corner.
   * @param to - The bottom right corner.
   */
  rect(key: string, [x0, y0]: Point, [x1, y1]: Point): void {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) this.dots(key, [x, y])
    }
  }

  /**
   * Fills an ellipse.
   *
   * @param key - The palette key.
   * @param centre - The middle of the ellipse.
   * @param radius - The horizontal and vertical radius.
   */
  oval(key: string, [cx, cy]: Point, [rx, ry]: Point): void {
    const size = this.cells.length
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.dots(key, [x, y])
      }
    }
  }

  /**
   * Draws a thick line through the points with a square brush, whose top left is on the line.
   *
   * @param key - The palette key.
   * @param width - The side of the brush.
   * @param points - The points to join, in order.
   */
  stroke(key: string, width: number, ...points: readonly Point[]): void {
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1]!
      const [x1, y1] = points[i]!
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1
      for (let step = 0; step <= steps; step++) {
        const x = Math.round(x0 + ((x1 - x0) * step) / steps)
        const y = Math.round(y0 + ((y1 - y0) * step) / steps)
        this.rect(key, [x, y], [x + width - 1, y + width - 1])
      }
    }
  }

  /**
   * Reads one pixel.
   *
   * @param x - The column.
   * @param y - The row.
   * @returns The palette key, or `.` when empty or off the picture.
   */
  at(x: number, y: number): string {
    return this.cells[y]?.[x] ?? EMPTY
  }
}

/** How a part is laid on the picture. */
export interface PartStyle {
  /** Rows the part is moved down by. */
  readonly dy?: number
  /** False for details such as eyes, painted without an outline. */
  readonly outline?: boolean
}

/** A square picture being painted. */
export class Picture {
  private readonly cells: string[][]

  /**
   * Creates an empty picture.
   *
   * @param size - The side in art pixels.
   */
  constructor(size: number) {
    this.cells = Array.from({ length: size }, () => new Array<string>(size).fill(EMPTY))
  }

  /**
   * Paints one part over what is there.
   *
   * @param draw - Draws the shapes of the part.
   * @param style - Where it goes and whether it is outlined.
   */
  part(draw: (layer: Layer) => void, { dy = 0, outline = true }: PartStyle = {}): void {
    const size = this.cells.length
    const layer = new Layer(size, dy)
    draw(layer)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const key = layer.at(x, y)
        if (key !== EMPTY) this.cells[y]![x] = key
        else if (outline && SIDES.some(([sx, sy]) => layer.at(x + sx, y + sy) !== EMPTY)) this.cells[y]![x] = OUTLINE
      }
    }
  }

  /**
   * Gives the painted picture.
   *
   * @returns One string per row.
   */
  grid(): PixelGrid {
    return this.cells.map((row) => row.join(''))
  }
}
