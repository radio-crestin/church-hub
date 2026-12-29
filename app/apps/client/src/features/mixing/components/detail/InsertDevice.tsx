import { useTranslation } from 'react-i18next'

import { DevicePanel } from './DevicePanel'
import { ParamSelect } from './ParamSelect'
import { ParamSwitch } from './ParamSwitch'
import type { ParamWrite } from './paramWrite'
import { FxRack } from '../../routing-fx/effects/FxRack'
import type { MixParamInfo } from '../../types'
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

/** The insert: which effect slot it uses, before or after the processing, and that effect with every setting, as the rack edits it. A WING has two, before and after the fader. */
export function InsertDevice({ device, disabled, onWrite }: InsertDeviceProps) {
  const { t } = useTranslation('mixing')
  const at = (param: string) => findParam(device.params, param)
  // X32 `insert/sel`, X Air `insert/fxslot`.
  const slot = at('insert/sel') ?? at('insert/fxslot')
  const postSlot = at('insert/post/fxslot')
  const position = at('insert/pos')

  return (
    <DevicePanel device={device} disabled={disabled} onWrite={onWrite}>
      <div className="flex w-full flex-col gap-3 sm:w-[22rem]">
        {postSlot ? (
          <>
            {slot && (
              <InsertPoint
                slot={slot}
                on={at('insert/on')}
                label={t('detail.insert.before')}
                disabled={disabled}
                onWrite={onWrite}
              />
            )}
            <div className="border-t border-line pt-3">
              <InsertPoint
                slot={postSlot}
                on={at('insert/post/on')}
                label={t('detail.insert.after')}
                disabled={disabled}
                onWrite={onWrite}
              />
            </div>
          </>
        ) : (
          <>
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
            <InsertedEffect slot={slot} disabled={disabled} />
          </>
        )}
      </div>
    </DevicePanel>
  )
}

/** One of a WING's two inserts: its effect slot, its own switch, and the effect, greyed while this insert is off. */
function InsertPoint({
  slot,
  on,
  label,
  disabled,
  onWrite,
}: {
  slot: MixParamInfo
  on: MixParamInfo | undefined
  label: string
  disabled?: boolean
  onWrite: ParamWrite
}) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 items-end gap-2">
        <ParamSelect
          info={slot}
          disabled={disabled}
          onWrite={onWrite}
          label={label}
        />
        {on && (
          <ParamSwitch
            info={on}
            disabled={disabled}
            onWrite={onWrite}
            text={t(on.value === true ? 'detail.on' : 'detail.off')}
          />
        )}
      </div>
      <div
        className={on?.value === false ? 'opacity-50' : ''}
        data-testid={`mixing-${on?.param.replaceAll('/', '-')}-effect`}
      >
        <InsertedEffect slot={slot} disabled={disabled} />
      </div>
    </div>
  )
}

/** The effect in an insert, with every setting; none in an empty one. */
function InsertedEffect({
  slot,
  disabled,
}: {
  slot: MixParamInfo | undefined
  disabled?: boolean
}) {
  const { t } = useTranslation('mixing')
  const number = insertedEffect(slot?.value)
  if (number === null) {
    return <p className="text-sm text-fg-hint">{t('detail.insert.none')}</p>
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-fg-label">
        {t('detail.insert.effect', { number })}
      </span>
      <FxRack number={number} disabled={disabled} />
    </div>
  )
}
