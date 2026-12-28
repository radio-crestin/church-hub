import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ClearSearchButton } from '~/ui/search'
import { EffectBrowserItem } from './EffectBrowserItem'
import { HostFxDialog } from './HostFxDialog'
import { PluginsSection } from './PluginsSection'
import { VoiceIsolatorFiles } from './VoiceIsolatorFiles'
import { useHostFxEffects } from '../hooks/useHostFxEffects'
import type { SlotRouting } from '../types'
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

interface AddEffectDialogProps {
  /** Where it goes: the end of this slot's chain. */
  slot: SlotRouting
  disabled: boolean
  onAdd: (effect: string) => void
  onClose: () => void
}

/**
 * "Add an effect" to a slot: one search over the built-in effects, by kind,
 * and the plug-ins on this computer; a press adds it at the end of the chain.
 */
export function AddEffectDialog({
  slot,
  disabled,
  onAdd,
  onClose,
}: AddEffectDialogProps) {
  const { t } = useTranslation('mixing')
  const { data: catalog } = useHostFxEffects()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const add = (effect: string) => {
    onAdd(effect)
    onClose()
  }

  const effects = (catalog?.effects ?? []).filter((effect) =>
    matchesEffect(query, [
      effect.name,
      t(`hostFx.category.${effect.category}`, effect.category),
      effect.description,
      ...effect.useFor,
    ]),
  )

  return (
    <HostFxDialog
      title={t('hostFx.chain.addTo', { name: slot.name })}
      onClose={onClose}
      testId="hostfx-browser"
    >
      <div className="flex flex-col gap-3">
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
            <ClearSearchButton
              inputRef={inputRef}
              onClear={() => setQuery('')}
            />
          )}
        </label>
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
                    onAdd={() => add(effect.id)}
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
          disabled={disabled}
          onAdd={add}
        />
      </div>
    </HostFxDialog>
  )
}
