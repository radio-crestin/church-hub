import type { ConsoleMixerRef } from './types'
import { getMixingStatus } from '../console/consoleConnection'
import { listSavedConsoles } from '../consoles/listSavedConsoles'
import { sameAddress } from '../consoles/sameAddress'

/**
 * The connected console as the mixer a write acted on: its saved id and
 * name, or its address and model when it isn't saved. The one place the
 * console snapshots name their mixer.
 */
export function consoleMixerRef(): ConsoleMixerRef {
  const connected = getMixingStatus().console
  if (!connected) throw new Error('No console is connected')
  const saved = listSavedConsoles().find((c) => sameAddress(c, connected))
  return {
    kind: 'console',
    id: saved?.id ?? `${connected.host}:${connected.port}`,
    name: saved?.name || connected.name || connected.model || connected.host,
  }
}
