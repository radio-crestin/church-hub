import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamKnob } from './ParamKnob'
import { ParamSelect } from './ParamSelect'
import type { ParamWrite } from './paramWrite'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { MixerFamily, MixParamInfo, MixState, MixStrip } from '../../types'
import { choiceLabel } from '../../utils/choiceLabel'
import type { Device } from '../../utils/deviceChain'
import { deviceParamLabel } from '../../utils/deviceParamLabel'

interface SendsDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

interface Send {
  /** Where it goes: a bus, an effect send (X Air), a matrix or an extra main (WING). */
  kind: 'bus' | 'fxsend' | 'matrix' | 'extramain'
  number: number
  level: MixParamInfo | undefined
  on: MixParamInfo | undefined
  /** Where on the channel it is taken (pre or post fader…), and its pan where the mix is stereo. */
  tap: MixParamInfo | undefined
  pan: MixParamInfo | undefined
}

/** The send a parameter belongs to: a strip's to a bus, a matrix or a main. */
function sendOf(
  info: MixParamInfo,
  family: MixerFamily | undefined,
): Omit<Send, 'level' | 'on' | 'tap' | 'pan'> | null {
  // A WING's by their names: `mix/mx3` is Matrix 3, `mix/m2` Main 2.
  const named = /^mix\/(mx?)(\d)\//.exec(info.param)
  if (named) {
    return {
      kind: named[1] === 'mx' ? 'matrix' : 'extramain',
      number: Number(named[2]),
    }
  }
  const { target } = info
  const sent = /^mix\/(\d{2})\//.exec(info.param)
  const number = target.kind === 'send' ? target.bus : Number(sent?.[1])
  if (!number) return null
  // An X32's buses and its main mix feed the matrices.
  if (family === 'x32' && (target.kind === 'bus' || target.kind === 'main')) {
    return { kind: 'matrix', number }
  }
  // On an X Air, sends 7-10 feed the four effects.
  return family === 'xair' && number > 6
    ? { kind: 'fxsend', number: number - 6 }
    : { kind: 'bus', number }
}

function stripsOf(mix: MixState | undefined, kind: Send['kind']): MixStrip[] {
  if (!mix) return []
  if (kind === 'bus') return mix.buses
  if (kind === 'fxsend') return mix.fxSends
  if (kind === 'extramain') return [mix.main, ...mix.extraMains]
  return mix.matrices
}

const lastPart = (param: string) => param.split('/').at(-1) ?? param

/** The channel's sends, each named after the mix it feeds: its level, its pan where that mix is stereo, and where it is taken; a send that is off is greyed. */
export function SendsDevice({ device, disabled, onWrite }: SendsDeviceProps) {
  const { t } = useTranslation('mixing')
  const { mix } = useMixingConsole()
  const family = useMixerTraits()?.family
  const sends = new Map<string, Send>()
  const keyOf = new Map<MixParamInfo, string>()
  for (const info of device.params) {
    const send = sendOf(info, family)
    if (!send) continue
    const key = `${send.kind}:${send.number}`
    keyOf.set(info, key)
    const entry = sends.get(key) ?? {
      ...send,
      level: undefined,
      on: undefined,
      tap: undefined,
      pan: undefined,
    }
    const part = lastPart(info.param)
    if (part === 'level') entry.level = info
    if (part === 'on') entry.on = info
    // X Air `tap`, X32 `type`.
    if (part === 'tap' || part === 'type') entry.tap = info
    if (part === 'pan') entry.pan = info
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
      <div className="flex flex-wrap gap-2">
        {[...sends.values()].map((send) =>
          send.level ? (
            <div
              key={`${send.kind}:${send.number}`}
              data-off={send.on?.value === false}
              data-testid={`mixing-send-${send.kind}-${send.number}`}
              className={`flex flex-col gap-1 rounded-lg border border-line p-1 ${
                send.on?.value === false ? 'opacity-50' : ''
              }`}
            >
              <div className="flex">
                <ParamKnob
                  info={send.level}
                  disabled={disabled}
                  onWrite={onWrite}
                  label={nameOf(send)}
                />
                {send.pan && (
                  <ParamKnob
                    info={send.pan}
                    disabled={disabled}
                    onWrite={onWrite}
                    label={t('detail.sends.part.pan')}
                  />
                )}
              </div>
              {send.tap && (
                <ParamSelect
                  info={send.tap}
                  disabled={disabled}
                  onWrite={onWrite}
                  label={t('detail.sends.part.tap')}
                  choiceName={(value) => choiceLabel('tap', value, t)}
                />
              )}
            </div>
          ) : null,
        )}
      </div>
    </DevicePanel>
  )
}
