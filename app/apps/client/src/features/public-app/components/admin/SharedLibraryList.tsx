import { useTranslation } from 'react-i18next'

import { SharedLibraryRow } from './SharedLibraryRow'
import { useSharedLibraries } from '../../hooks/useSharedLibraries'
import { ListMessage } from '../ListMessage'
import { LoadMoreButton } from '../LoadMoreButton'

/** Every shared song library, for a Church Hub super admin: Church Hub's own, then the churches', newest publish first. */
export function SharedLibraryList() {
  const { t } = useTranslation('churches')
  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useSharedLibraries()
  const all = data?.pages.flatMap((page) => page.libraries) ?? []
  const libraries = [
    ...all.filter((library) => !library.churchId),
    ...all
      .filter((library) => library.churchId)
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')),
  ]

  if (isLoading) {
    return <div className="h-40 rounded-xl bg-field" aria-busy="true" />
  }
  if (isError) return <ListMessage>{t('admin.failed')}</ListMessage>
  return (
    <div className="space-y-3" data-testid="shared-libraries">
      {libraries.length === 0 ? (
        <ListMessage>{t('admin.libraries.none')}</ListMessage>
      ) : (
        <ul className="-mx-3 divide-y divide-line border-t border-line">
          {libraries.map((library) => (
            <SharedLibraryRow key={library.sourceId} library={library} />
          ))}
        </ul>
      )}
      {hasNextPage && (
        <LoadMoreButton
          label={t('admin.showMore')}
          busy={isFetchingNextPage}
          onClick={() => fetchNextPage()}
          testId="shared-libraries-more"
        />
      )}
    </div>
  )
}
