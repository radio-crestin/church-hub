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
  // The very address typed is the page meant, tried only if it is a new one.
  const isTyped = ({ url }: WebPageConfig) =>
    isWebAddress(typed) &&
    withoutScheme(url).toLowerCase() === withoutScheme(typed).toLowerCase()
  const known = used.find(isTyped)
  const address = isOffered && !known && isWebAddress(typed) ? typed : ''
  const trial = useTriedWebPage(address)
  // It has said its name: it answers, however long the rest of it takes.
  const isNamed =
    !!trial.url && !!trial.title && trial.title !== new URL(trial.url).hostname
  const usedPage = (page: WebPageConfig): AddItemMatch => ({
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
  })

  return {
    typedPage: address
      ? {
          key: 'web-address',
          icon: Globe,
          title: trial.title || withoutScheme(address),
          detail: trial.url ?? address,
          adds: trial.url ? adds({ url: trial.url, title: trial.title }) : null,
          preview: <WebPagePreview trial={trial} />,
          isTrying: trial.isTrying && !isNamed,
          problem: trial.error,
        }
      : known
        ? usedPage(known)
        : null,
    usedPages: used.filter((page) => !isTyped(page)).map(usedPage),
  }
}
