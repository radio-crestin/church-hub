import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamSelect } from './ParamSelect'
import type { ParamWrite } from './paramWrite'
import { useTargetParams } from '../../hooks/useTargetParams'
import { FxSetting } from '../../routing-fx/effects/FxSetting'
import { type Device, findParam } from '../../utils/deviceChain'

interface InsertDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

/** How many of the inserted effect's parameters show before "Show every parameter". */
const SHOWN_FX_PARAMS = 6

/** The effect slot an insert uses: "FX3L" and "Fx2A" are effects 3 and 2; AUX returns have none. */
function insertedEffect(slot: unknown): number | null {
  const match = typeof slot === 'string' ? /^fx(\d)/i.exec(slot) : null
  return match ? Number(match[1]) : null
}

/** The insert: which effect slot it uses, before or after the processing, and that effect's type and first parameters. */
export function InsertDevice({ device, disabled, onWrite }: InsertDeviceProps) {
  const { t } = useTranslation('mixing')
  // X32 `insert/sel`, X Air `insert/fxslot`.
  const slot =
    findParam(device.params, 'insert/sel') ??
    findParam(device.params, 'insert/fxslot')
  const position = findParam(device.params, 'insert/pos')
  const effect = insertedEffect(slot?.value)
  const fx = useTargetParams(
    effect === null ? null : { kind: 'fx', number: effect },
  )
  const fxType = fx.data?.find((info) => info.param === 'type')
  const fxParams = (fx.data ?? [])
    .filter((info) => /^par\/\d+$/.test(info.param))
    .slice(0, SHOWN_FX_PARAMS)

  return (
    <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
      <div className="flex w-full flex-col gap-3 sm:w-[13.5rem]">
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
          <>
            {fxType && (
              <ParamSelect
                info={fxType}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.insert.effect', { number: effect })}
              />
            )}
            <div className="grid grid-cols-3 gap-x-1 gap-y-2">
              {fxParams.map((info) => (
                <FxSetting
                  key={info.address}
                  info={info}
                  disabled={disabled}
                  onWrite={onWrite}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </DevicePanel>
  )
}
