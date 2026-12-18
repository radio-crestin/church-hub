import { pad2 } from '@church-hub/mixer-osc'

import { dcaList } from './dcaList'
import { formatDb } from './formatDb'
import { mainAssign } from './mainAssign'
import { playsUsbReturn } from './playsUsbReturn'
import { soloLoopChannels } from './soloLoopChannels'
import { soloLoopSends } from './soloLoopSends'
import type {
  ConsoleRead,
  SoloLoop,
  SoloLoopProblem,
  SoloLoopStatus,
} from './types'
import type { ConsoleKind } from '../types'

const level = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : -90

/** What is unsafe about the loop channels as the console has them, with the write that puts each right. */
export function checkSoloLoop(
  read: ConsoleRead,
  kind: ConsoleKind,
  loop: SoloLoop | undefined,
): SoloLoopStatus {
  const channels = soloLoopChannels(loop)
  const problems: SoloLoopProblem[] = channels.flatMap((channel) => {
    const ch = `/ch/${pad2(channel)}`
    const found: SoloLoopProblem[] = []
    if (read(`${ch}/mix/on`) === 'ON') {
      found.push({
        channel,
        kind: 'unmuted',
        severity: 'warning',
        fix: { address: `${ch}/mix/on`, value: 'OFF' },
        what: `Ch ${channel} is unmuted: the phones loop is heard wherever this channel goes.`,
      })
    }
    const main = `${ch}/mix/${mainAssign(kind)}`
    if (read(main) === 'ON') {
      found.push({
        channel,
        kind: 'main',
        severity: 'danger',
        fix: { address: main, value: 'OFF' },
        what: `Ch ${channel} is assigned to the main: that feeds the phones back into themselves.`,
      })
    }
    for (const send of soloLoopSends(kind)) {
      const address = `${ch}/mix/${send.index}/level`
      const db = level(read(address))
      if (db <= -90) continue
      found.push({
        channel,
        kind: 'send',
        send: { what: send.what, to: send.to, db },
        severity: 'danger',
        fix: { address, value: -90 },
        what: `Ch ${channel} sends ${formatDb(db)} to ${send.what}: a pre-fader send feeds it even while the channel is muted, so the phones come back round.`,
      })
    }
    if (playsUsbReturn(read, kind, channel)) {
      found.push({
        channel,
        kind: 'usbReturn',
        severity: 'danger',
        ...(kind === 'xair' && {
          fix: { address: `${ch}/preamp/rtnsw`, value: 'OFF' },
        }),
        what: `Ch ${channel} plays its USB return instead of its input: it doesn't hear the phones loop at all.`,
      })
    }
    const dcas = dcaList(read(`${ch}/grp/dca`))
    if (dcas.length > 0) {
      found.push({
        channel,
        kind: 'dca',
        dcas,
        severity: 'warning',
        fix: { address: `${ch}/grp/dca`, value: 0 },
        what: `Ch ${channel} is in DCA ${dcas.join(', ')}: unmuting that DCA unmutes the loop.`,
      })
    }
    return found
  })
  return {
    channels,
    problems,
    safe: !problems.some((p) => p.severity === 'danger'),
  }
}
