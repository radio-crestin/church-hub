import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamSelect } from './ParamSelect'
import { ParamSwitch } from './ParamSwitch'
import type { ParamWrite } from './paramWrite'
import { FxRack } from '../../routing-fx/effects/FxRack'
import { type Device, findParam } from '../../utils/deviceChain'

interface InsertDeviceProps {
  device: Device
  disabled?: boolean
  onWrite: ParamWrite
}

/** The effect slot an insert uses: "FX3L", "Fx2A" and "FX12" are effects 3, 2 and 12; AUX returns have none. */
function insertedEffect(slot: unknown): number | null {
  const match = typeof slot === 'string' ? /^fx(\d+)/i.exec(slot) : null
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
  // A WING's second insert, after the fader.
  const after = {
    on: findParam(device.params, 'insert/post/on'),
    slot: findParam(device.params, 'insert/post/fxslot'),
  }
  const afterEffect = insertedEffect(after.slot?.value)

  return (
    <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
      <div className="flex w-full flex-col gap-3 sm:w-[22rem]">
        <div className="grid grid-cols-2 gap-2">
          {slot && (
            <ParamSelect
              info={slot}
              disabled={disabled}
              onWrite={onWrite}
              label={t(
                after.slot ? 'detail.insert.before' : 'param.insert.sel',
              )}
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
          <InsertedEffect number={effect} disabled={disabled} />
        )}
        {after.slot && (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <div className="grid grid-cols-2 items-end gap-2">
              <ParamSelect
                info={after.slot}
                disabled={disabled}
                onWrite={onWrite}
                label={t('detail.insert.after')}
              />
              {after.on && (
                <ParamSwitch
                  info={after.on}
                  disabled={disabled}
                  onWrite={onWrite}
                  text={t(after.on.value === true ? 'detail.on' : 'detail.off')}
                />
              )}
            </div>
            {afterEffect !== null && (
              <InsertedEffect number={afterEffect} disabled={disabled} />
            )}
          </div>
        )}
      </div>
    </DevicePanel>
  )
}

/** The effect in an insert, with every setting. */
function InsertedEffect({
  number,
  disabled,
}: {
  number: number
  disabled?: boolean
}) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-fg-label">
        {t('detail.insert.effect', { number })}
      </span>
      <FxRack number={number} disabled={disabled} />
    </div>
  )
}
