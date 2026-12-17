/** A moment in the service marked on the Timeline ("Sermon", "Worship"). */
export interface MixLocator {
  id: number
  name: string
  /** The moment it marks (Unix ms). */
  at: number
}
