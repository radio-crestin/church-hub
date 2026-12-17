import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ClearSearchButton } from '~/ui/search'
import { useFollowStatus } from '../../hooks/useFollowStatus'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixLayers } from '../../hooks/useMixLayers'
import type { LayerRef } from '../../types'
import { sameLayer } from '../../utils/sameLayer'
import { AddOverride } from '../mixes/AddOverride'
import { LayerList } from '../mixes/LayerList'
import { SceneList } from '../scenes/SceneList'

interface BrowserPaneProps {
  /** The mix open in the Service view, if one is. */
  open: LayerRef | null
  onOpen: (layer: LayerRef) => void
  /** Opens the Changes view, where a snapshot's comparison shows. */
  onShowComparison: () => void
}

/**
 * The browser: one search over what can be applied to the mix: the mixes (the
 * default and its overrides) and the snapshots; macros and the rest join it
 * as they arrive.
 */
export function BrowserPane({
  open,
  onOpen,
  onShowComparison,
}: BrowserPaneProps) {
  const { t } = useTranslation('mixing')
  const { canControl, isConnected } = useMixingConsole()
  const { data: layers = [] } = useMixLayers()
  const { data: follow } = useFollowStatus()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const winning = follow?.following
    ? (follow.activeLayers.at(-1) ?? null)
    : null
  // An override just added sets nothing yet: listed until it does.
  const isUnsaved =
    open !== null &&
    open.scope !== 'default' &&
    !layers.some((layer) => sameLayer(layer, open))
  const listed = isUnsaved
    ? [...layers, { ...open, values: [], affectsRoom: false, updatedAt: 0 }]
    : layers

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
      <h3 className="px-2 text-xs text-fg-hint">{t('browser.mixes')}</h3>
      <LayerList
        layers={listed}
        winning={winning}
        selected={open}
        query={query}
        onSelect={onOpen}
      />
      {canControl && <AddOverride onAdd={onOpen} />}
      <p className="px-2 text-xs text-fg-hint">{t('mixes.order')}</p>
      <SceneList
        kind="snapshot"
        canTake={isConnected}
        query={query}
        onShowComparison={onShowComparison}
        testId="mixing-browser-snapshots"
      />
    </div>
  )
}
