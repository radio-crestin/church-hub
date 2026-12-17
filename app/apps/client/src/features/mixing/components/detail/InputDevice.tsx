import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamKnob } from './ParamKnob'
import { ParamSelect } from './ParamSelect'
import { ParamSwitch } from './ParamSwitch'
import type { ParamWrite } from './paramWrite'
import type { MixParamInfo } from '../../types'
import type { Device } from '../../utils/deviceChain'

interface InputDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

/** The input: the preamp's gain and phantom power, trim, phase and the low cut. */
export function InputDevice({ device, disabled, onWrite }: InputDeviceProps) {
  const { t } = useTranslation('mixing')
  const own = (param: string) =>
    device.params.find(
      (info) => info.target.kind !== 'headamp' && info.param === param,
    )
  const preamp = (param: string) =>
    device.params.find(
      (info) => info.target.kind === 'headamp' && info.param === param,
    )
  const knobs = [preamp('gain'), own('preamp/trim'), own('preamp/hpf')].filter(
    (info): info is MixParamInfo => info !== undefined,
  )
  const switches: [MixParamInfo | undefined, string][] = [
    [preamp('phantom'), t('detail.input.phantomShort')],
    [own('preamp/invert'), t('detail.input.invertShort')],
    [own('preamp/hpon'), t('detail.input.lowCutShort')],
  ]
  const slope = own('preamp/hpslope')

  return (
    <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
      <div className="flex flex-col gap-3">
        <div className="flex gap-1">
          {knobs.map((info) => (
            <ParamKnob
              key={info.address}
              info={info}
              disabled={disabled}
              onWrite={onWrite}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {switches.map(([info, text]) =>
            info ? (
              <ParamSwitch
                key={info.address}
                info={info}
                disabled={disabled}
                onWrite={onWrite}
                text={text}
              />
            ) : null,
          )}
        </div>
        {slope && (
          <div className="w-28">
            <ParamSelect info={slope} disabled={disabled} onWrite={onWrite} />
          </div>
        )}
      </div>
    </DevicePanel>
  )
}
