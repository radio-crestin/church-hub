import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ClearSearchButton } from '~/ui/search'
import { EffectBrowserItem } from './EffectBrowserItem'
import { PluginsSection } from './PluginsSection'
import { VoiceIsolatorFiles } from './VoiceIsolatorFiles'
import { useBroadcastAction } from '../../broadcast/hooks/useBroadcastAction'
import { useBroadcastTarget } from '../../broadcast/hooks/useBroadcastTarget'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useChainActions } from '../hooks/useChainActions'
import { useHostFxEffects } from '../hooks/useHostFxEffects'
import { useHostFxRouting } from '../hooks/useHostFxRouting'
import { useTargetSlot } from '../hooks/useTargetSlot'
import { matchesEffect } from '../utils/matchesEffect'

/** The built-in effects' kinds, in the order a sound engineer reaches for them. */
const CATEGORIES = [
  'voice',
  'reverb',
  'delay',
  'dynamics',
  'eq',
  'color',
  'modulation',
]

/**
 * The effects browser (the workspace's left pane in Stream): one search
 * over the built-in effects, by kind, and the plug-ins on this computer.
 * Click an effect to add it to the chosen slot, or drag it onto any slot.
 */
export function EffectsBrowser() {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const { data: catalog } = useHostFxEffects()
  const { data: routing } = useHostFxRouting(true)
  const [target] = useTargetSlot()
  const slot = routing?.slots.find((s) => s.slotId === target)
  const chain = useChainActions(target ?? '')
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  // While the broadcast desk is open, a click adds to its selected strip instead (built-in effects only).
  const broadcastAt = useBroadcastTarget()
  const broadcastAdd = useBroadcastAction<{ at: string; effect: string }>(
    'broadcast_insert_add',
  )
  const addEffect = (effect: string) =>
    broadcastAt
      ? broadcastAdd.run({ at: broadcastAt, effect })
      : chain.addEffect(effect)
  const disabled =
    !canControl ||
    (broadcastAt ? broadcastAdd.isPending : !slot || chain.adding)

  const effects = (catalog?.effects ?? []).filter((effect) =>
    matchesEffect(query, [
      effect.name,
      t(`hostFx.category.${effect.category}`, effect.category),
      effect.description,
      ...effect.useFor,
    ]),
  )

  return (
    <div className="flex flex-col gap-3 p-3" data-testid="hostfx-browser">
      <label className="relative flex items-center">
        <span className="sr-only">{t('hostFx.browser.search')}</span>
        <Search
          aria-hidden="true"
          strokeWidth={1.5}
          className="pointer-events-none absolute left-2.5 h-4 w-4 text-fg-hint"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('hostFx.browser.search')}
          data-testid="hostfx-browser-search"
          className="h-9 w-full rounded-[10px] border border-line bg-field pr-8 pl-8 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
        />
        {query && (
          <ClearSearchButton inputRef={inputRef} onClear={() => setQuery('')} />
        )}
      </label>
      <p
        className="px-2 text-xs text-fg-hint"
        data-testid="hostfx-browser-target"
      >
        {!canControl
          ? t('hostFx.browser.viewOnly')
          : broadcastAt
            ? t('hostFx.browser.addsToBroadcast', { name: broadcastAt })
            : slot
              ? t('hostFx.browser.addsTo', { name: slot.name })
              : t('hostFx.browser.noSlot')}
      </p>
      <h3 className="px-2 text-[13px] font-medium text-fg">
        {t('hostFx.browser.builtIn')}
      </h3>
      {CATEGORIES.map((category) => {
        const listed = effects.filter((e) => e.category === category)
        if (listed.length === 0) return null
        return (
          <div key={category}>
            <h4 className="px-2 pb-1 text-xs text-fg-hint">
              {t(`hostFx.category.${category}`)}
            </h4>
            <ul>
              {listed.map((effect) => (
                <EffectBrowserItem
                  key={effect.id}
                  effect={effect.id}
                  name={effect.name}
                  info={`${effect.name}: ${effect.description}`}
                  disabled={disabled}
                  onAdd={() => addEffect(effect.id)}
                />
              ))}
            </ul>
            {listed.some((e) => e.id === 'voice-isolator') && (
              <VoiceIsolatorFiles />
            )}
          </div>
        )
      })}
      {catalog && effects.length === 0 && (
        <p className="px-2 text-sm text-fg-hint">
          {t('hostFx.browser.nothing')}
        </p>
      )}
      <PluginsSection
        plugins={(catalog?.installed.plugins ?? []).filter((plugin) =>
          matchesEffect(query, [plugin.name, plugin.vendor, plugin.category]),
        )}
        note={catalog?.installed.note}
        disabled={disabled || broadcastAt !== null}
        onAdd={chain.addEffect}
      />
    </div>
  )
}
