import { Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  useTriedWebPage,
  useWebPages,
  type WebPageConfig,
} from '~/features/presentation/web-page'
import { WebPagePreview } from '../components/WebPagePreview'
import type { AddItemMatch } from '../types'
import { isWebAddress } from '../utils/isWebAddress'
import { matchesWords } from '../utils/matchesWords'

const MOST_USED = 4

const withoutScheme = (url: string) =>
  url
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '')

const adds = (itemConfig: WebPageConfig): AddItemMatch['adds'] => ({
  media: { itemType: 'web_page', itemConfig },
})

/**
 * The web address typed, as the page it leads to, and the pages used before
 * whose name or address has what is typed.
 */
export function useWebPageMatches(
  typed: string,
  isOffered: boolean,
): { typedPage: AddItemMatch | null; usedPages: AddItemMatch[] } {
  const { t } = useTranslation('common')
  const { data } = useWebPages()
  const used = isOffered
    ? (data?.used ?? []).filter(({ url, title }) =>
        matchesWords(typed, `${title} ${url}`),
      )
    : []
  const isUsed = used.some(
    ({ url }) => withoutScheme(url) === withoutScheme(typed),
  )
  const address = isOffered && !isUsed && isWebAddress(typed) ? typed : ''
  const trial = useTriedWebPage(address)

  return {
    typedPage: address
      ? {
          key: 'web-address',
          icon: Globe,
          title: trial.title || withoutScheme(address),
          detail: trial.url ?? address,
          adds: trial.url ? adds({ url: trial.url, title: trial.title }) : null,
          preview: <WebPagePreview trial={trial} />,
          isTrying: trial.isTrying,
          problem: trial.error,
        }
      : null,
    usedPages: used.slice(0, MOST_USED).map((page) => ({
      key: `web-page-${page.url}`,
      icon: Globe,
      title: page.title,
      detail: withoutScheme(page.url),
      adds: adds(page),
      // Not opened to look at: only so many are open at once, and one more
      // would close the page the operator has ready.
      preview: (
        <p className="text-sm text-fg-label">{t('addMenu.usedPagePreview')}</p>
      ),
    })),
  }
}
