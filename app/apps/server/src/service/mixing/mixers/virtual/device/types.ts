/** A virtual mixer as device_list shows it (AI Mixing's software mixer). */
export interface VirtualDevice {
  id: string
  kind: 'software'
  name: string
  sourceDeviceId: string | null
  /** The console's name, or null when it follows whichever console is chosen (or the console was removed). */
  sourceName: string | null
  /** The room it mixes for: its own, else its console's, else the active room. */
  roomId: string
  /** Its console inputs follow the chosen console now: its source is that console, or whichever is chosen. */
  following: boolean
}
