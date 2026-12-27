import { LoaderCircle, RotateCw, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixerSearch } from './useMixerSearch'
import { useSavedConsoles } from '../../../hooks/useSavedConsoles'
import type { NewMixer } from '../../../service/addSavedConsole'
import { mixerAddress } from '../mixerAddress'

interface FoundMixersProps {
  isAdding: boolean
  onAdd: (mixer: NewMixer) => void
}

/** The mixers that answer on this computer's network, each one tap to add. */
export function FoundMixers({ isAdding, onAdd }: FoundMixersProps) {
  const { t } = useTranslation('mixing')
  const { found, isSearching, isError, searchAgain } = useMixerSearch()
  const { data } = useSavedConsoles()
  const known = new Set(data?.consoles.map(mixerAddress))

  return (
    <section
      aria-label={t('mixersPage.onNetwork')}
      className="flex flex-col gap-1.5"
      data-testid="add-mixer-found"
      data-searching={isSearching}
    >
      <div className="flex min-h-8 items-center gap-2">
        <p
          role="status"
          className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-fg-hint"
        >
          {isSearching && (
            <LoaderCircle
              strokeWidth={1.75}
              className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
              aria-hidden
            />
          )}
          {t(isSearching ? 'mixersPage.searching' : 'mixersPage.onNetwork')}
        </p>
        {!isSearching && (
          <Button
            variant="secondary"
            size="sm"
            onClick={searchAgain}
            data-testid="add-mixer-search-again"
          >
            <RotateCw strokeWidth={1.75} className="h-3.5 w-3.5" aria-hidden />
            {t('mixersPage.searchAgain')}
          </Button>
        )}
      </div>
      {found.length > 0 ? (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {found.map((mixer) => {
            const name =
              [mixer.model, mixer.name].filter(Boolean).join(' · ') ||
              mixer.host
            const isKnown = known.has(mixerAddress(mixer))
            return (
              <li
                key={mixerAddress(mixer)}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5"
              >
                <SlidersHorizontal
                  size={18}
                  strokeWidth={1.5}
                  className="shrink-0 text-fg-label"
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">
                    {name}
                  </span>
                  <span className="block truncate text-xs tabular-nums text-fg-hint">
                    {mixer.host}
                  </span>
                </span>
                {isKnown ? (
                  <span className="shrink-0 text-xs text-fg-hint">
                    {t('mixersPage.inList')}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    disabled={isAdding}
                    aria-label={t('mixersPage.addNamed', { name })}
                    onClick={() =>
                      onAdd({
                        kind: mixer.kind,
                        host: mixer.host,
                        port: mixer.port,
                        name: mixer.name || mixer.model,
                      })
                    }
                    data-testid="add-mixer-found-add"
                  >
                    {t('mixersPage.add')}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        !isSearching && (
          <p
            data-testid="add-mixer-none"
            className="rounded-xl border border-line px-4 py-3 text-sm text-fg-label"
          >
            {t(isError ? 'mixersPage.searchFailed' : 'mixersPage.noneFound')}
          </p>
        )
      )}
    </section>
  )
}
