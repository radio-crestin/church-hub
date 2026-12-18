import type { RecordingDevice } from './types'
import { connectedSession } from '../console/consoleConnection'
import type { ConsoleSession } from '../console/consoleSession'
import { getActiveConsole } from '../tools/getActiveConsole'

/** The connected console, the key its recordings, sound card and routing are kept under, and how a recording names it. */
export function currentConsole(): {
  session: ConsoleSession
  key: string
  device: RecordingDevice
} {
  const session = connectedSession()
  const saved = getActiveConsole().console
  const { kind, host } = session.address
  return {
    session,
    key: saved?.id ?? `${kind}:${host}`,
    device: {
      consoleId: saved?.id ?? null,
      name: saved?.name ?? kind,
      kind,
    },
  }
}
