import type { Command, CommandError, WorldState } from '../simulation/engine/types'
import type { TilePos } from '../shared/utils/grid'
import { listResources } from '../simulation/selectors'
import type { BushView, Newcomer, Snapshot, TileProblem, ToolMode } from './storeTypes'

/** What the map tool needs from the store. */
export interface MapToolDeps {
  world: () => WorldState
  selectedId: () => string | null
  check: (command: Command) => CommandError | null
  issue: (command: Command) => CommandError | null
  publish: () => void
}

/** The Creator tool on the map: current tool, tile check and the picked bush. */
export class MapTool {
  private tool: ToolMode = 'select'
  private newcomer: Newcomer = { sex: 'female', archetype: 'explorer' }
  private tileProblem: TileProblem | null = null
  private bushId: string | null = null
  private readonly deps: MapToolDeps

  /**
   * Starts with the select tool.
   *
   * @param deps - Reads and actions of the store.
   */
  constructor(deps: MapToolDeps) {
    this.deps = deps
  }

  /**
   * Switches the current tool, clears the tile problem and publishes; the same tool does nothing.
   *
   * @param tool - The tool to use.
   */
  setTool = (tool: ToolMode): void => {
    if (tool === this.tool) return
    this.tool = tool
    this.tileProblem = null
    this.deps.publish()
  }

  /**
   * Sets what the `add_human` tool will put on the map, clears the tile problem and publishes.
   *
   * @param newcomer - The sex and archetype of the next human.
   */
  setNewcomer = (newcomer: Newcomer): void => {
    this.newcomer = { ...newcomer }
    this.tileProblem = null
    this.deps.publish()
  }

  /**
   * Whether the current tool can act on `tile`; null means the pointer is off the map. A new
   * reason is published, so the panel can show it. Always true with the select tool.
   *
   * @param tile - The tile under the pointer, or null when it is off the map.
   * @returns True when the tool can act there, or there is nothing to check.
   */
  checkTile = (tile: TilePos | null): boolean => {
    const problem = tile && this.tool !== 'select' ? this.problemAt(tile) : null
    if (problem !== this.tileProblem) {
      this.tileProblem = problem
      this.deps.publish()
    }
    return problem === null
  }

  /**
   * A click on `tile`: the current tool acts on it; with the select tool its bush is picked.
   *
   * @param tile - The clicked tile.
   */
  pickTile = (tile: TilePos): void => {
    if (this.tool === 'select') {
      this.bushId = this.bushAt(tile)
      this.deps.publish()
      return
    }
    const command = this.commandAt(tile)
    if (command) this.deps.issue(command)
    this.checkTile(tile)
  }

  /**
   * Gives the current tool.
   *
   * @returns The tool mode.
   */
  toolMode = (): ToolMode => this.tool

  /** Forgets the picked bush, without publishing. */
  dropBush(): void {
    this.bushId = null
  }

  /**
   * Gives this tool's part of the snapshot.
   *
   * @returns The tool, newcomer, tile problem and picked bush.
   */
  snapshotPart(): Pick<Snapshot, 'tool' | 'newcomer' | 'tileProblem' | 'bush'> {
    return { tool: this.tool, newcomer: this.newcomer, tileProblem: this.tileProblem, bush: this.bushView() }
  }

  /**
   * Builds the command the current tool would issue on a tile.
   *
   * @param pos - The tile that was clicked.
   * @returns The command, or null when the tool is select or there is no selected human to move.
   */
  private commandAt(pos: TilePos): Command | null {
    if (this.tool === 'place_food') return { type: 'place_food', pos, amount: this.deps.world().config.foodCapacity }
    if (this.tool === 'add_human') return { type: 'add_human', pos, ...this.newcomer }
    const selected = this.deps.selectedId()
    if (this.tool === 'move_human' && selected !== null) return { type: 'move_human', humanId: selected, pos }
    return null
  }

  /**
   * Finds why the current tool cannot act on a tile.
   *
   * @param tile - The tile under the pointer.
   * @returns The command error, `no_human` when the tool has no command, or null when the command is valid.
   */
  private problemAt(tile: TilePos): TileProblem | null {
    const command = this.commandAt(tile)
    return command ? this.deps.check(command) : 'no_human'
  }

  /**
   * Finds the food bush on a tile.
   *
   * @param tile - The tile to look at.
   * @returns The bush id, or null when the tile holds none.
   */
  private bushAt({ x, y }: TilePos): string | null {
    const bush = listResources(this.deps.world()).find((r) => r.kind === 'food' && r.pos.x === x && r.pos.y === y)
    return bush?.id ?? null
  }

  /**
   * Describes the selected bush for the Creator panel.
   *
   * @returns The id, amount and capacity of the selected bush, or null when none is selected or it is gone.
   */
  private bushView(): BushView | null {
    const bush = this.bushId === null ? undefined : this.deps.world().resources[this.bushId]
    return bush?.kind === 'food' ? { id: bush.id, amount: bush.amount, capacity: bush.capacity } : null
  }
}
