import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { selectedTranslationIdsQuery } from '../hooks/useSelectedBibleTranslations'
import { translationsQuery } from '../hooks/useTranslations'

/**
 * The translation the Bible page reads (the first selected one that is
 * installed), loaded the way the page's useSelectedBibleTranslations reads it.
 */
export async function primaryTranslationId(): Promise<number | undefined> {
  const [selectedIds, translations] = await Promise.all([
    cacheQuery(selectedTranslationIdsQuery()),
    cacheQuery(translationsQuery()),
  ])
  return selectedIds?.find((id) => translations?.some((t) => t.id === id))
}
