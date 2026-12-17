import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamKnob } from './ParamKnob'
import type { ParamWrite } from './paramWrite'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { MixParamInfo, MixState, MixStrip } from '../../types'
import type { Device } from '../../utils/deviceChain'
import { deviceParamLabel } from '../../utils/deviceParamLabel'

interface SendsDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

interface Send {
  /** Where it goes: a bus, an effect send (X Air) or a matrix. */
  kind: 'bus' | 'fxsend' | 'matrix'
  number: number
  level: MixParamInfo | undefined
  on: MixParamInfo | undefined
}

/** The send a parameter belongs to: a channel's to a bus, or a bus's or the main mix's to a matrix. */
function sendOf(
  info: MixParamInfo,
  isXair: boolean,
): Omit<Send, 'level' | 'on'> | null {
  if (info.target.kind === 'send') {
    const bus = info.target.bus
    // On an X Air, sends 7-10 feed the four effects.
    return isXair && bus > 6
      ? { kind: 'fxsend', number: bus - 6 }
      : { kind: 'bus', number: bus }
  }
  const matrix = /^mix\/(\d{2})\//.exec(info.param)
  return matrix ? { kind: 'matrix', number: Number(matrix[1]) } : null
}

function stripsOf(mix: MixState | undefined, kind: Send['kind']): MixStrip[] {
  if (!mix) return []
  if (kind === 'bus') return mix.buses
  if (kind === 'fxsend') return mix.fxSends
  return mix.matrices
}

const lastPart = (param: string) => param.split('/').at(-1) ?? param

/** The channel's sends as knobs named after the mix they feed; a send that is off is greyed. */
export function SendsDevice({ device, disabled, onWrite }: SendsDeviceProps) {
  const { t } = useTranslation('mixing')
  const { status, mix } = useMixingConsole()
  const isXair = status?.console?.kind === 'xair'
  const sends = new Map<string, Send>()
  const keyOf = new Map<MixParamInfo, string>()
  for (const info of device.params) {
    const send = sendOf(info, isXair)
    if (!send) continue
    const key = `${send.kind}:${send.number}`
    keyOf.set(info, key)
    const entry = sends.get(key) ?? { ...send, level: undefined, on: undefined }
    const part = lastPart(info.param)
    if (part === 'level') entry.level = info
    if (part === 'on') entry.on = info
    sends.set(key, entry)
  }
  const nameOf = ({ kind, number }: Pick<Send, 'kind' | 'number'>) =>
    stripsOf(mix, kind).find((strip) => strip.number === number)?.name ||
    t(`strip.${kind}`, { number })
  const labelOf = (info: MixParamInfo) => {
    const key = keyOf.get(info)
    const send = key ? sends.get(key) : undefined
    if (!send) return undefined
    return t('detail.sends.paramLabel', {
      send: nameOf(send),
      param: t(`detail.sends.part.${lastPart(info.param)}`, {
        defaultValue: deviceParamLabel(lastPart(info.param), t),
      }),
    })
  }

  return (
    <DevicePanel
      device={device}
      disabled={disabled}
      onWrite={onWrite}
      labelOf={labelOf}
    >
      <div className="grid grid-flow-col grid-rows-2 justify-start gap-x-1 gap-y-2">
        {[...sends.values()].map((send) =>
          send.level ? (
            <div
              key={`${send.kind}:${send.number}`}
              data-off={send.on?.value === false}
              className={send.on?.value === false ? 'opacity-50' : undefined}
            >
              <ParamKnob
                info={send.level}
                disabled={disabled}
                onWrite={onWrite}
                label={nameOf(send)}
              />
            </div>
          ) : null,
        )}
      </div>
    </DevicePanel>
  )
}
