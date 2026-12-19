import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamSelect } from './ParamSelect'
import type { ParamWrite } from './paramWrite'
import { FxRack } from '../../routing-fx/effects/FxRack'
import { type Device, findParam } from '../../utils/deviceChain'

interface InsertDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

/** The effect slot an insert uses: "FX3L" and "Fx2A" are effects 3 and 2; AUX returns have none. */
function insertedEffect(slot: unknown): number | null {
  const match = typeof slot === 'string' ? /^fx(\d)/i.exec(slot) : null
  return match ? Number(match[1]) : null
}

/** The insert: which effect slot it uses, before or after the processing, and that effect with every setting, as the rack edits it. */
export function InsertDevice({ device, disabled, onWrite }: InsertDeviceProps) {
  const { t } = useTranslation('mixing')
  // X32 `insert/sel`, X Air `insert/fxslot`.
  const slot =
    findParam(device.params, 'insert/sel') ??
    findParam(device.params, 'insert/fxslot')
  const position = findParam(device.params, 'insert/pos')
  const effect = insertedEffect(slot?.value)

  return (
    <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
      <div className="flex w-full flex-col gap-3 sm:w-[22rem]">
        <div className="grid grid-cols-2 gap-2">
          {slot && (
            <ParamSelect
              info={slot}
              disabled={disabled}
              onWrite={onWrite}
              label={t('param.insert.sel')}
            />
          )}
          {position && (
            <ParamSelect
              info={position}
              disabled={disabled}
              onWrite={onWrite}
            />
          )}
        </div>
        {effect === null ? (
          <p className="text-sm text-fg-hint">{t('detail.insert.none')}</p>
        ) : (
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-fg-label">
              {t('detail.insert.effect', { number: effect })}
            </span>
            <FxRack number={effect} disabled={disabled} />
          </div>
        )}
      </div>
    </DevicePanel>
  )
}
