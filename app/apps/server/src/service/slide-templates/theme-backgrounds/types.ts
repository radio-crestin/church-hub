/** Where a moving background is, for the pages that offer it. */
export interface MovingBackgroundState {
  name: string
  /** In bytes. */
  size: number
  /** `online`: not chosen yet; `ready`: on this PC, played offline. */
  status: 'online' | 'downloading' | 'ready' | 'failed'
  /** 0 to 1. */
  progress: number
}
