import { type ConsoleScene, readConsoleScene } from './readConsoleScene'
import { connectedSession } from '../console/consoleConnection'

/** How long a full read serves other readers of the same moment. */
const FRESH_MS = 1000

let last: {
  session: object
  at: number
  scene: Promise<ConsoleScene>
} | null = null

/**
 * The connected console's whole scene, read once for everyone who asks
 * within a second (the connect backup and the watch baseline both read it
 * as the console connects). Never for a diff against now or a restore,
 * which need the console as it is.
 */
export function sharedConsoleScene(): Promise<ConsoleScene> {
  const session = connectedSession()
  const now = Date.now()
  if (last && last.session === session && now - last.at < FRESH_MS) {
    return last.scene
  }
  const scene = readConsoleScene()
  last = { session, at: now, scene }
  // A failed read is nobody's to share.
  scene.catch(() => {
    if (last?.scene === scene) last = null
  })
  return scene
}
