import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  type LibraryLoading,
  useLibraryLoading,
} from '../hooks/useLibraryLoading'

/** What the row says: the part still loading that the user waits for most. */
function loadingText(loading: LibraryLoading) {
  if (loading.isStuck) return 'libraryLoading.stuck'
  if (loading.church) return 'libraryLoading.church'
  if (loading.songs) return 'libraryLoading.songs'
  return 'libraryLoading.bible'
}

/**
 * One quiet row in the sidebar while the app's database still fills in
 * behind its pages (a browser's first sync, a guest's song library, its
 * Bible): grey like every status, gone by itself once it arrived. The
 * pages work meanwhile.
 */
export function LibraryLoadingIndicator({
  isCollapsed,
}: {
  isCollapsed: boolean
}) {
  const { t } = useTranslation('sidebar')
  const loading = useLibraryLoading()
  if (!loading.church && !loading.songs && !loading.bible) return null
  const label = t(loadingText(loading))

  return (
    <div
      role="status"
      data-testid="library-loading-indicator"
      data-tooltip={isCollapsed ? label : undefined}
      className={`flex w-full h-9 max-md:h-11 items-center gap-3 rounded-lg px-3 md:px-2.5 text-sm text-fg-label ${isCollapsed ? 'md:justify-center' : ''}`}
    >
      <Loader2
        size={18}
        strokeWidth={1.5}
        className="shrink-0 animate-spin motion-reduce:animate-none"
        aria-hidden
      />
      <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>
        {label}
      </span>
    </div>
  )
}
