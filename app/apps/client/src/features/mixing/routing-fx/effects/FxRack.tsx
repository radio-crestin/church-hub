import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { FxSettings } from './FxSettings'
import { FxTypeSelect } from './FxTypeSelect'
import { GRAPHIC_EQ_TYPES, NO_EFFECT } from './fxTypes'
import { TapTempo } from './TapTempo'
import type { ParamWrite } from '../../components/detail/paramWrite'
import { useMixWriter } from '../../hooks/useMixWriter'
import { useTargetParams } from '../../hooks/useTargetParams'

interface FxRackProps {
  /** The effects slot, 1-4 on an X Air. */
  number: number
  disabled?: boolean
}

/**
 * One effects slot of the console: the effect it holds and every one of its
 * settings, in the effect's own names and units. Each change is written,
 * read back and logged like any other.
 */
export function FxRack({ number, disabled }: FxRackProps) {
  const { t } = useTranslation('mixing')
  const params = useTargetParams({ kind: 'fx', number })
  const write = useMixWriter()
  const onWrite = useCallback<ParamWrite>(
    (info, value, end) =>
      write({ target: info.target, param: info.param, value }, end),
    [write],
  )

  if (params.isLoading) {
    return <p className="text-sm text-fg-hint">{t('detail.loading')}</p>
  }
  if (params.isError || !params.data) {
    return <p className="text-sm text-fg-hint">{t('detail.unavailable')}</p>
  }
  const type = params.data.find((info) => info.param === 'type')
  // Named and scaled by the effect it holds (an X Air's); the X32's come unnamed, so they stay on the console.
  const settings = params.data.filter(
    (info) =>
      /^(?:par\/\d+|mix)$/.test(info.param) &&
      !(info.type.kind === 'linf' && info.type.min <= -100000),
  )
  // A delay's Time (ms) can be tapped in, as X AIR Edit's Tap does.
  const time = settings.find(
    (info) => info.description === 'Time' && info.unit === 'ms',
  )
  return (
    <div
      className="flex flex-col gap-4"
      data-testid={`mixing-fx-rack-${number}`}
    >
      {type && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1 sm:max-w-64">
            <FxTypeSelect info={type} disabled={disabled} onWrite={onWrite} />
          </div>
          {time && (
            <TapTempo time={time} disabled={disabled} onWrite={onWrite} />
          )}
        </div>
      )}
      {type?.value !== NO_EFFECT && (
        <FxSettings
          params={settings}
          graphicEq={
            typeof type?.value === 'string' && GRAPHIC_EQ_TYPES.has(type.value)
          }
          disabled={disabled}
          onWrite={onWrite}
        />
      )}
    </div>
  )
}
