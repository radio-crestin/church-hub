import { soloSwitchStrip } from '@church-hub/mixer-osc'

import type { ListenRequest } from './listenThroughLoop'
import type { ListenSession } from './types'
import { mixerFamily } from '../family/mixerFamily'
import type { ListenTake } from '../recordings/types'
import type { SoloLoop } from '../soloLoop/types'

const SOLO_SETTINGS = {
  pfl: 'PFL: before the fader',
  afl: 'AFL: after the fader',
} as const

/** What a listen's take keeps about how it was heard: the strip soloed, the solo setting, the loop. */
export function listenTake(
  listen: ListenSession,
  request: Pick<ListenRequest, 'mode' | 'name'>,
  loop: SoloLoop | undefined,
  usbSends: number[],
): ListenTake {
  const model = mixerFamily(listen.session.address.kind)
  const strip = soloSwitchStrip(model, listen.soloSwitch)?.strip
  return {
    target: {
      kind: strip?.kind ?? listen.strip,
      number: strip?.number ?? null,
      label: listen.label,
      soloSwitch: listen.soloSwitch,
    },
    soloSettings: request.mode
      ? SOLO_SETTINGS[request.mode]
      : "the console's own PFL/AFL setting",
    loop: {
      channels: loop?.channels ?? [],
      usbSends,
      ...(loop?.offsetDb !== undefined && { offsetDb: loop.offsetDb }),
    },
    named: Boolean(request.name?.trim()),
  }
}
