import { CloudDownload } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page/EmptyState'
import { LibraryStuck } from './LibraryStuck'
import { useLibraryLoading } from '../hooks/useLibraryLoading'

/**
 * A page of the church's library with nothing to show. While the library
 * still arrives (its first sync) nobody knows yet that it is empty: the
 * page says what it waits for. Then `children`, the page's own empty state.
 */
export function EmptyLibraryPage({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common')
  const { church, isStuck } = useLibraryLoading()
  if (!church) return <>{children}</>
  if (isStuck) return <LibraryStuck />
  return (
    <EmptyState
      icon={CloudDownload}
      title={t('libraryArriving.title')}
      hint={t('libraryArriving.hint')}
      testId="library-arriving"
    />
  )
}
