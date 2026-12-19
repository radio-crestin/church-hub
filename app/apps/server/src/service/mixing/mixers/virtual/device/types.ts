/** The broadcast mix as a device (AI Mixing's software mixer): saved once listed with device_add_software_mixer. */
export interface VirtualDeviceSettings {
  name: string
  /** The saved console it reads from (its USB inputs, its mutes); null: whichever console is chosen. */
  sourceConsoleId: string | null
  /** A room of its own; absent: its console's room. */
  roomId?: string
}

/** The broadcast mix as device_list shows it. */
export interface VirtualDevice {
  id: 'virtual'
  kind: 'software'
  name: string
  sourceDeviceId: string | null
  /** The console's name, or null when it follows whichever console is chosen (or the console was removed). */
  sourceName: string | null
  /** The room it mixes for: its own, else its console's, else the active room. */
  roomId: string
  /** It follows the chosen console now: its source is that console, or it follows whichever is chosen. */
  following: boolean
}
