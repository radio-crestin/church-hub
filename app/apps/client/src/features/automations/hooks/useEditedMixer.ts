import { useMixingConsole } from '~/features/mixing/hooks/useMixingConsole'
import { useMixers } from '~/features/mixing/mixers/hooks/useMixers'
import type { ConsoleKind, MixState, MixStrip } from '~/features/mixing/types'
import { allStrips } from '~/features/mixing/utils/allStrips'
import type { MixerRef } from '../types'
import { numberedStrips } from '../utils/numberedStrips'

const CHANNELS: Record<ConsoleKind, number> = {
  x32: 32,
  practice: 32,
  xair: 16,
  wing: 40,
}

export interface EditedMixer {
  /** It is the one connected now: its names show, and it can be tried. */
  connected: boolean
  mix: MixState | undefined
  /** Its strips, the main mix last; by number only while it isn't connected. */
  strips: MixStrip[]
  /** An X Air and a WING name their effects' settings; an X32 doesn't. */
  namesEffects: boolean
}

/** The mixer an automation is for, as far as it is known now. */
export function useEditedMixer(mixer: MixerRef | null): EditedMixer {
  const { status, isConnected, mix } = useMixingConsole()
  const { data: mixers = [] } = useMixers()
  const active = mixers.find((one) => one.active)
  const isActive = mixer === null || mixer.id === active?.id
  const connected = isConnected && isActive && mix !== undefined
  const console = isActive
    ? status?.console?.kind
    : mixers.find((one) => one.id === mixer.id)?.console?.kind
  return {
    connected,
    mix: connected ? mix : undefined,
    strips: connected
      ? allStrips(mix)
      : numberedStrips(console ? CHANNELS[console] : 16),
    namesEffects: status?.console?.kind !== 'x32',
  }
}
