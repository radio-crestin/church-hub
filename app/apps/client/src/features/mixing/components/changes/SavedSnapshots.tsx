import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ClearSearchButton } from '~/ui/search'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixScenes } from '../../hooks/useMixScenes'
import { SceneList } from '../scenes/SceneList'

/** From this many on, the list is too long to look through. */
const SEARCHED_FROM = 8

/** Every snapshot of the mix: take or import one, find it, compare it, go back to it, rename, download or delete it. */
export function SavedSnapshots() {
  const { t } = useTranslation('mixing')
  const { isConnected } = useMixingConsole()
  const { data: snapshots = [] } = useMixScenes({ kind: 'snapshot' })
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-col gap-3">
      {(snapshots.length >= SEARCHED_FROM || query) && (
        <label className="relative flex items-center">
          <span className="sr-only">{t('scenes.search')}</span>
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
            placeholder={t('scenes.search')}
            data-testid="mixing-snapshots-search"
            className="h-9 w-full rounded-[10px] border border-line bg-field pl-8 pr-8 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
          />
          {query && (
            <ClearSearchButton
              inputRef={inputRef}
              onClear={() => setQuery('')}
            />
          )}
        </label>
      )}
      <SceneList
        kind="snapshot"
        canTake={isConnected}
        query={query}
        testId="mixing-snapshots"
      />
    </div>
  )
}
