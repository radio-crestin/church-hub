import {
  type SoloSwitch,
  soloSwitches,
  soloSwitchForAddress,
  soloSwitchStrip,
} from '@church-hub/mixer-osc'

import { soloModelOf } from './soloModelOf'
import { MixingInputError } from '../console/mixingErrors'
import type { ConsoleKind } from '../types'

/** The solo switch of a strip as the console names it ("ch/05", "bus/1", "lr"); throws for a strip with none. */
export function soloSwitchOfStrip(
  kind: ConsoleKind,
  strip: string,
): SoloSwitch {
  const model = soloModelOf(kind)
  const path = `/${strip.replace(/^\/+|\/+$/g, '')}`
  const found = soloSwitchStrip(model, soloSwitchForAddress(model, path) ?? -1)
  if (found) return found
  const kinds = [...new Set(soloSwitches(model).map((s) => s.strip.kind))]
  throw new MixingInputError(
    `${strip} has no solo switch on this console. It solos: ${kinds.join(', ')}`,
    'noSoloSwitch',
  )
}
