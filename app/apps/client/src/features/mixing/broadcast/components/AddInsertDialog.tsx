import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { useHostFxEffects } from '../../hostfx/hooks/useHostFxEffects'
import { matchesEffect } from '../../hostfx/utils/matchesEffect'
import { useBroadcastAction } from '../hooks/useBroadcastAction'

interface AddInsertDialogProps {
  /** Where it goes, as the tools name it. */
  at: string
  /** The strip's name, for the title. */
  name: string
  onClose: () => void
}

/**
 * "Add an effect" to a strip of the broadcast mix: the computer's built-in effects (plug-ins never run here: they
 * could stall the stream), found by name, kind or what they are for; a tap adds it at the end of the chain.
 */
export function AddInsertDialog({ at, name, onClose }: AddInsertDialogProps) {
  const { t } = useTranslation('mixing')
  const { data: catalog } = useHostFxEffects()
  const add = useBroadcastAction<{ at: string; effect: string }>(
    'broadcast_insert_add',
  )
  const [query, setQuery] = useState('')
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
      title={t('broadcast.chain.addTitle', { name })}
      description={t('broadcast.chain.addDescription')}
      onClose={onClose}
      footer={
        <Button variant="ghost" onClick={onClose}>
          {t('hostFx.close')}
        </Button>
      }
      testId="broadcast-add-insert"
    >
      <label className="relative mb-3 flex items-center">
        <span className="sr-only">{t('hostFx.browser.search')}</span>
        <Search
          aria-hidden="true"
          strokeWidth={1.5}
          className="pointer-events-none absolute left-2.5 h-4 w-4 text-fg-hint"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('hostFx.browser.search')}
          data-testid="broadcast-add-search"
          className="h-9 w-full rounded-[10px] border border-line bg-field pr-3 pl-8 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
        />
      </label>
      <ul className="flex flex-col">
        {effects.map((effect) => (
          <li key={effect.id}>
            <button
              type="button"
              disabled={add.isPending}
              onClick={() =>
                add.run({ at, effect: effect.id }, () => onClose())
              }
              data-testid={`broadcast-add-${effect.id}`}
              className="flex min-h-11 w-full flex-col justify-center rounded-lg px-2 py-1.5 text-left hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="text-sm font-medium text-fg">
                {effect.name}
                <span className="ml-2 text-xs font-normal text-fg-hint">
                  {t(`hostFx.category.${effect.category}`, effect.category)}
                </span>
              </span>
              <span className="line-clamp-1 text-xs text-fg-hint">
                {effect.description}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {catalog && effects.length === 0 && (
        <p className="px-2 text-sm text-fg-hint">
          {t('hostFx.browser.nothing')}
        </p>
      )}
    </HostFxDialog>
  )
}
