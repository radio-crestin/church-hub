import type { SoloSwitch } from '@church-hub/mixer-osc'

import { channelLabel } from '../../channelLabel'

/** The strip a solo switch solos, with its channel's name: `Ch 5 "Bass"`, "DCA 2". */
export const soloLabel = (
  { strip, label }: SoloSwitch,
  names: Record<string, string>,
): string =>
  strip.kind === 'channel' && strip.number !== undefined
    ? channelLabel(strip.number, names)
    : label
