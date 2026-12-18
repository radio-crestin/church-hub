/** A moment in the service marked in the Changes view ("Sermon", "Worship"). */
export interface MixLocator {
  id: number
  name: string
  /** The moment it marks (Unix ms). */
  at: number
}
