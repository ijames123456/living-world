import type { CameraFocus } from '../shared/types/camera'
import { groupOrigin } from '../simulation/communityView'
import type { WorldState } from '../simulation/engine/types'
import { compareStrings } from '../shared/utils/compare'
import { DEFAULT_ZOOM, ZOOM_MAX, ZOOM_MIN, type Snapshot } from './storeTypes'

/** What the player looks at: selected human, follow, camera request and zoom. */
export class ViewState {
  private selected: string | null = null
  private follow = false
  /** What the camera was asked to show, until the scene takes it. */
  private focus: CameraFocus | null = null
  private zoomLevel = DEFAULT_ZOOM
  private readonly world: () => WorldState
  private readonly publish: () => void

  /**
   * Starts with nobody selected, at the default zoom.
   *
   * @param world - Gives the world being looked at.
   * @param publish - Publishes a new snapshot.
   */
  constructor(world: () => WorldState, publish: () => void) {
    this.world = world
    this.publish = publish
  }

  /**
   * Stores the selected human without publishing; clearing the selection also stops following.
   *
   * @param id - The human to select, or null for none.
   */
  select(id: string | null): void {
    this.selected = id
    if (id === null) this.follow = false
  }

  /** Stops following when the selected human is gone, without publishing. */
  dropFollowIfGone(): void {
    // The camera cannot follow someone who is gone; the selection stays to show the record.
    if (this.selected !== null && !(this.selected in this.world().humans)) this.follow = false
  }

  /**
   * Following needs a selected human; with none, it stays off.
   *
   * @param following - True to make the camera follow the selected human.
   */
  setFollowing = (following: boolean): void => {
    const next = following && this.selected !== null && this.selected in this.world().humans
    if (next === this.follow) return
    this.follow = next
    this.publish()
  }

  /**
   * Asks the camera to go to a shelter and stops following; an unknown id does nothing.
   *
   * @param id - The shelter.
   */
  focusShelter = (id: string): void => {
    const shelter = this.world().structures[id]
    if (!shelter) return
    this.focus = { pos: { ...shelter.pos }, size: shelter.size }
    this.follow = false
    this.publish()
  }

  /**
   * Asks the camera to show every living member of a group, its founder first if still in it, and
   * stops following; a group with no living member does nothing.
   *
   * @param id - The group.
   */
  focusGroup = (id: string): void => {
    const memberIds = Object.values(this.world().humans)
      .filter((human) => human.memory.group?.id === id)
      .map((human) => human.id)
    if (memberIds.length === 0) return
    const { founderId } = groupOrigin(id)
    memberIds.sort((a, b) => Number(b === founderId) - Number(a === founderId) || compareStrings(a, b))
    this.focus = { memberIds }
    this.follow = false
    this.publish()
  }

  /**
   * Hands the pending camera request to the scene, once.
   *
   * @returns The request, or null when there is none.
   */
  takeFocus = (): CameraFocus | null => {
    const focus = this.focus
    this.focus = null
    return focus
  }

  /** Zooms the camera in by one level, within the allowed range. */
  zoomIn = (): void => this.setZoom(this.zoomLevel + 1)

  /** Zooms the camera out by one level, within the allowed range. */
  zoomOut = (): void => this.setZoom(this.zoomLevel - 1)

  /**
   * Gives the current camera zoom level.
   *
   * @returns The zoom level.
   */
  zoom = (): number => this.zoomLevel

  /**
   * Gives the id of the selected human.
   *
   * @returns The id, or null when nobody is selected.
   */
  selectedHumanId = (): string | null => this.selected

  /**
   * Tells whether the camera follows the selected human.
   *
   * @returns True when following.
   */
  isFollowing = (): boolean => this.follow

  /**
   * Gives this state's part of the snapshot.
   *
   * @returns The selected human, follow and zoom.
   */
  snapshotPart(): Pick<Snapshot, 'selectedHumanId' | 'following' | 'zoom'> {
    return { selectedHumanId: this.selected, following: this.follow, zoom: this.zoomLevel }
  }

  /**
   * Sets the zoom, clamped to the allowed range, and publishes when it changed.
   *
   * @param level - The wanted zoom level.
   */
  private setZoom(level: number): void {
    const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, level))
    if (next === this.zoomLevel) return
    this.zoomLevel = next
    this.publish()
  }
}
