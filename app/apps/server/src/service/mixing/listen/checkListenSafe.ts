import { pad2, type SoloSwitch } from '@church-hub/mixer-osc'

import { MixingInputError } from '../console/mixingErrors'
import { dcaList } from '../soloLoop/dcaList'
import { mainAssign } from '../soloLoop/mainAssign'
import { soloLoopChannels } from '../soloLoop/soloLoopChannels'
import { soloLoopSends } from '../soloLoop/soloLoopSends'
import type { ConsoleRead, SoloLoop } from '../soloLoop/types'
import type { ConsoleKind } from '../types'

const level = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : -90

/**
 * What soloing a strip would do to the solo loop: the loop channel itself, or a mix that carries it, puts the phones
 * into their own loop, which rings up to full scale. Throws MixingInputError with why; nothing is written.
 */
export function checkListenSafe(
  read: ConsoleRead,
  kind: ConsoleKind,
  loop: SoloLoop | undefined,
  sw: SoloSwitch,
): void {
  const channels = soloLoopChannels(loop)
  const { kind: strip, number } = sw.strip
  if (
    strip === 'channel' &&
    number !== undefined &&
    channels.includes(number)
  ) {
    throw new MixingInputError(
      `Ch ${number} is the solo loop itself: soloing it feeds the loop into the loop. Pick the strip you want to hear.`,
      'listenFeedsLoop',
    )
  }
  for (const channel of channels) {
    const ch = `/ch/${pad2(channel)}`
    const loopIs = `Ch ${channel} (the solo loop)`
    if (
      (strip === 'main' || strip === 'mono') &&
      read(`${ch}/mix/${mainAssign(kind)}`) === 'ON'
    ) {
      throw new MixingInputError(
        `${loopIs} is assigned to the main: soloing the main feeds the phones back into themselves.`,
        'listenFeedsLoop',
      )
    }
    const sendIndex =
      strip === 'bus'
        ? number
        : strip === 'fxsend' && kind === 'xair' && number !== undefined
          ? number + 6
          : undefined
    if (
      sendIndex !== undefined &&
      level(read(`${ch}/mix/${pad2(sendIndex)}/level`)) > -90
    ) {
      const what = soloLoopSends(kind)[sendIndex - 1]?.what ?? sw.label
      throw new MixingInputError(
        `${loopIs} sends to ${what}: soloing it feeds the phones back into themselves.`,
        'listenFeedsLoop',
      )
    }
    if (
      strip === 'dca' &&
      number !== undefined &&
      dcaList(read(`${ch}/grp/dca`)).includes(number)
    ) {
      throw new MixingInputError(
        `${loopIs} is in DCA ${number}: soloing that DCA solos the loop.`,
        'listenFeedsLoop',
      )
    }
  }
}
