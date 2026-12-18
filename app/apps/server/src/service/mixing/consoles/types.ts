import type { SoloLoop } from '../soloLoop/types'
import type { ConsoleAddress } from '../types'

/** A console this computer knows (Settings › Consoles): one is connected at a time. */
export interface SavedConsole extends ConsoleAddress {
  id: string
  /** What people call it: "Main hall X32", "Youth room XR18". */
  name: string
  /** The room it mixes in (Mixing › Settings › Rooms); absent: the first room. */
  roomId?: string
  /** Its Phones out cabled back into one or two inputs, for Listen (Settings › This device). */
  soloLoop?: SoloLoop
}
