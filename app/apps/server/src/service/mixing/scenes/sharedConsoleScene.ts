import { type ConsoleScene, readConsoleScene } from './readConsoleScene'
import { connectedSession } from '../console/consoleConnection'

/** How long a finished full read still serves other readers of the same moment. */
const FRESH_MS = 1000

let last: {
  session: object
  /** When the read finished; null while it is still running. */
  doneAt: number | null
  scene: Promise<ConsoleScene>
} | null = null

/**
 * The connected console's whole scene, read once for everyone who asks
 * while it is being read or within a second after (the connect backup and
 * the watch baseline both read it as the console connects). Never for a
 * diff against now or a restore, which need the console as it is.
 */
export function sharedConsoleScene(): Promise<ConsoleScene> {
  const session = connectedSession()
  if (
    last &&
    last.session === session &&
    (last.doneAt === null || Date.now() - last.doneAt < FRESH_MS)
  ) {
    return last.scene
  }
  const scene = readConsoleScene()
  const entry: NonNullable<typeof last> = { session, doneAt: null, scene }
  last = entry
  scene.then(
    () => {
      entry.doneAt = Date.now()
    },
    // A failed read is nobody's to share.
    () => {
      if (last === entry) last = null
    },
  )
  return scene
}
