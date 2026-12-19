import { applyBroadcastTracked } from './changes/applyBroadcastTracked'
import { broadcastTarget } from './changes/broadcastTarget'
import { readBroadcast } from './store/readBroadcast'
import type { BroadcastConfig } from './types'
import type { VirtualSection } from '../mixers/virtual/virtualSections'

type SavedSetup = Omit<BroadcastConfig, 'output'>

/** The broadcast mix's setup without its output (that stays this computer's: its target and port). */
function captureSetup(): SavedSetup {
  const { output: _output, ...setup } = readBroadcast().config
  return setup
}

/**
 * The broadcast mix in a virtual mixer configuration: its whole setup, put back as one change (checked by the mix,
 * taken between two blocks). Whether it runs and which leg is on air stay as they are.
 */
export const broadcastSection: VirtualSection = {
  key: 'broadcast',
  capture: captureSetup,
  apply: async (saved, log) => {
    if (!saved || typeof saved !== 'object') return 0
    if (JSON.stringify(saved) === JSON.stringify(captureSetup())) return 0
    const { output } = readBroadcast().config
    const value = JSON.stringify({ ...(saved as SavedSetup), output })
    const result = await applyBroadcastTracked({
      ...log.writer,
      groupId: log.groupId,
      changes: [{ target: broadcastTarget(), param: 'config', value }],
    })
    return result.applied.length
  },
}
