import { movingFields } from './movingFields'
import { isOn, numberOr, type SceneRead, textOf } from './sceneReader'
import type { ConsoleKind } from '../../types'
import { LIMITS } from '../planner/modelLimits'
import { channelStrip, pad2 } from '../planner/stripPaths'
import type { ChannelNow, ConsoleModel, SendNow } from '../types'

/** A channel's sends: X Air level and tap per send; X32 on, level and the pair's type (read on the odd send). */
function sendsNow(read: SceneRead, model: ConsoleModel, ch: string): SendNow[] {
  const count =
    model === 'xair' ? LIMITS.xair.buses + LIMITS.xair.sendFx : LIMITS.x32.buses
  return Array.from({ length: count }, (_, i): SendNow => {
    const send = i + 1
    const at = `${ch}/mix/${pad2(send)}`
    const tap =
      model === 'xair'
        ? textOf(read(`${at}/tap`))
        : textOf(
            read(`${ch}/mix/${pad2(send % 2 === 1 ? send : send - 1)}/type`),
          )
    return {
      send,
      levelDb: numberOr(read(`${at}/level`), -90),
      on: model === 'xair' || isOn(read(`${at}/on`)),
      tap,
    }
  })
}

/** X32 input blocks of 8: "1-8", "9-16", … */
const blockName = (channel: number) => {
  const first = Math.floor((channel - 1) / 8) * 8 + 1
  return `${first}-${first + 7}`
}

/** A channel strip as the scene has it. */
export function readChannelNow(
  read: SceneRead,
  kind: ConsoleKind,
  model: ConsoleModel,
  channel: number,
): ChannelNow {
  const ch = `/${channelStrip(channel)}`
  return {
    channel,
    name: textOf(read(`${ch}/config/name`)),
    hpf: {
      on: isOn(read(`${ch}/preamp/hpon`)),
      hz: numberOr(read(`${ch}/preamp/hpf`), 20),
    },
    eq: {
      on: isOn(read(`${ch}/eq/on`)),
      bands: [1, 2, 3, 4].map((band) => ({
        band,
        type: textOf(read(`${ch}/eq/${band}/type`)),
        hz: numberOr(read(`${ch}/eq/${band}/f`)),
        gainDb: numberOr(read(`${ch}/eq/${band}/g`)),
        q: numberOr(read(`${ch}/eq/${band}/q`)),
      })),
    },
    gateOn: isOn(read(`${ch}/gate/on`)),
    compOn: isOn(read(`${ch}/dyn/on`)),
    dcaMask: numberOr(read(`${ch}/grp/dca`)),
    usbReturn:
      model === 'xair'
        ? isOn(read(`${ch}/preamp/rtnsw`))
        : textOf(read(`/config/routing/IN/${blockName(channel)}`)).startsWith(
            'CARD',
          ),
    sends: sendsNow(read, model, ch),
    fields: Object.fromEntries(
      movingFields(kind).flatMap((f) => {
        const value = read(`${ch}/${f}`)
        return value === undefined ? [] : [[f, value]]
      }),
    ),
  }
}
