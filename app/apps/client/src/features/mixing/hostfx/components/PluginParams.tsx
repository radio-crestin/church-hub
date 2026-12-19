import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EffectParamKnob } from './EffectParamKnob'
import { usePluginParams } from '../hooks/usePluginParams'

/** Knobs a plug-in card shows at once; the search finds the rest. */
const SHOWN = 8

interface PluginParamsProps {
  slotId: string
  effectId: string
  name: string
  canControl: boolean
  onSet: (params: Record<string, number>) => void
}

/** A running plug-in's own parameters as knobs, with a search over the rest (a plug-in can have hundreds). */
export function PluginParams({
  slotId,
  effectId,
  name,
  canControl,
  onSet,
}: PluginParamsProps) {
  const { t } = useTranslation('mixing')
  const [filter, setFilter] = useState('')
  const { data } = usePluginParams(slotId, effectId, filter.trim(), true)
  const params = (data?.params ?? []).filter((p) => !p.readOnly && !p.bypass)

  return (
    <div className="flex flex-col gap-2">
      <input
        type="search"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        placeholder={t('hostFx.plugin.search')}
        aria-label={t('hostFx.plugin.searchOf', { name })}
        className="h-8 w-full rounded-lg border border-line bg-panel px-2 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
      />
      <div className="grid grid-cols-4 gap-x-2 gap-y-1 max-sm:grid-cols-3">
        {params.slice(0, SHOWN).map((param) => (
          <EffectParamKnob
            key={param.id}
            param={{ ...param, id: String(param.id) }}
            value={param.value}
            effectName={name}
            disabled={!canControl}
            onSet={(value) => onSet({ [String(param.id)]: value })}
            testId={`hostfx-plugin-param-${param.id}`}
          />
        ))}
      </div>
      {params.length > SHOWN && (
        <p className="text-xs text-fg-hint">
          {t('hostFx.plugin.more', { count: params.length - SHOWN })}
        </p>
      )}
    </div>
  )
}
