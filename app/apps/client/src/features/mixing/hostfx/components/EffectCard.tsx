import { ListRestart, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { EffectBypass } from './EffectBypass'
import { EffectParamKnob } from './EffectParamKnob'
import { PluginControls } from './PluginControls'
import { GainReductionMeter } from '../../meters/components/GainReductionMeter'
import type { EffectChange } from '../hooks/useSetEffect'
import type { ChainEffect, EffectInfo, LiveEffect } from '../types'
import { meterId } from '../utils/meterId'

interface EffectCardProps {
  slotId: string
  effect: ChainEffect
  /** The built-in effect's description; undefined for an installed plug-in. */
  info: EffectInfo | undefined
  /** What the engine runs now, while it runs the slot. */
  live: LiveEffect | undefined
  canControl: boolean
  onSet: (
    change: Omit<EffectChange, 'slotId' | 'effectId'> & { preset?: string },
  ) => void
  onRemove: () => void
  /** Its test id, when not a Host FX slot's (the broadcast mix's inserts). */
  testId?: string
  /** Its gain reduction's key in the levels frame, when not a Host FX slot's. */
  reductionId?: string
}

/**
 * One effect of a slot's chain, like a device in Ableton's chain: its
 * on/off dot, name and "⋯" (presets, remove), then its knobs, the gain
 * reduction it makes, or an installed plug-in's own controls.
 */
export function EffectCard({
  slotId,
  effect,
  info,
  live,
  canControl,
  onSet,
  onRemove,
  testId = `hostfx-effect-${slotId}-${effect.id}`,
  reductionId = meterId(slotId, effect.id),
}: EffectCardProps) {
  const { t } = useTranslation('mixing')
  const name = info?.name ?? live?.name ?? effect.effect
  const knobs = info?.params.filter((p) => !p.meter) ?? []
  const reduces = info?.params.some((p) => p.meter && p.id === 'reduction')
  const items: ActionMenuItem[] = [
    ...(info?.presets ?? []).map((preset) => ({
      id: `preset-${preset.name}`,
      label: preset.label ?? preset.name,
      description: preset.description,
      icon: <ListRestart size={18} strokeWidth={1.5} />,
      onSelect: () => onSet({ preset: preset.name }),
      disabled: !canControl,
      testId: `${testId}-preset`,
    })),
    {
      id: 'remove',
      label: t('hostFx.effect.remove'),
      icon: <Trash2 size={18} strokeWidth={1.5} />,
      onSelect: onRemove,
      disabled: !canControl,
      testId: `${testId}-remove`,
    },
  ]

  return (
    <section
      aria-label={name}
      data-testid={testId}
      data-bypass={effect.bypass}
      className="flex min-w-0 shrink-0 flex-col rounded-lg bg-field max-sm:w-full"
    >
      <header className="flex min-h-10 items-center gap-1 pr-1 pl-1">
        <EffectBypass
          name={name}
          bypass={effect.bypass}
          disabled={!canControl}
          onToggle={() => onSet({ bypass: !effect.bypass })}
          testId={`${testId}-bypass`}
        />
        <h4 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">
          {name}
        </h4>
        {live?.format && (
          <span className="rounded-md bg-panel px-1.5 py-0.5 text-xs text-fg-label">
            {live.format.toUpperCase()}
          </span>
        )}
        {canControl && (
          <ActionMenu
            size="compact"
            label={t('hostFx.effect.more', { name })}
            items={items}
            testId={`${testId}-more`}
          />
        )}
      </header>
      <div
        className={`flex gap-3 px-3 pb-3 ${effect.bypass ? 'opacity-50' : ''}`}
      >
        {knobs.length > 0 && (
          <div className="grid grid-cols-4 gap-x-2 gap-y-1 max-sm:grid-cols-3">
            {knobs.map((param) => (
              <EffectParamKnob
                key={param.id}
                param={param}
                value={effect.params[param.id]}
                effectName={name}
                disabled={!canControl}
                onSet={(value) => onSet({ params: { [param.id]: value } })}
                testId={`${testId}-${param.id}`}
              />
            ))}
          </div>
        )}
        {reduces && (
          <GainReductionMeter
            stripId={reductionId}
            device="comp"
            className="h-[4.5rem] w-1.5 shrink-0 self-center"
            testId={`${testId}-reduction`}
          />
        )}
        {!info && (
          <PluginControls
            slotId={slotId}
            effectId={effect.id}
            name={name}
            plugin={live?.plugin ?? null}
            canControl={canControl}
            onSet={(params) => onSet({ params })}
          />
        )}
      </div>
    </section>
  )
}
