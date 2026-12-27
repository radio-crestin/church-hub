import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ClearSearchButton } from '~/ui/search'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { SceneList } from '../scenes/SceneList'

/**
 * The browser: one search over what can be applied to the mix: the snapshots;
 * macros and the rest join it as they arrive.
 */
export function BrowserPane() {
  const { t } = useTranslation('mixing')
  const { isConnected } = useMixingConsole()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-col gap-3 p-3">
      <label className="relative flex items-center">
        <span className="sr-only">{t('browser.search')}</span>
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
          placeholder={t('browser.search')}
          data-testid="mixing-browser-search"
          className="h-9 w-full rounded-[10px] border border-line bg-field pl-8 pr-8 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-base"
        />
        {query && (
          <ClearSearchButton inputRef={inputRef} onClear={() => setQuery('')} />
        )}
      </label>
      <SceneList
        kind="snapshot"
        canTake={isConnected}
        query={query}
        testId="mixing-browser-snapshots"
      />
    </div>
  )
}
