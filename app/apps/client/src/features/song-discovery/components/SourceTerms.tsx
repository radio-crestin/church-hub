import { useTranslation } from 'react-i18next'

import { openExternalUrl } from '~/features/livestream/utils/openInBrowser'
import type { SongSource } from '../providers'

/** Where a source's songs come from and what anyone may do with them. */
export function SourceTerms({ source }: { source: SongSource }) {
  const { t } = useTranslation('songDiscovery')
  const { homepage, terms } = source
  if (!homepage || !terms) return null
  const site = new URL(homepage).host.replace(/^www\./, '')
  return (
    <p className="pr-2 pb-1.5 pl-9 text-xs text-fg-hint">
      <a
        href={homepage}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => {
          event.preventDefault()
          void openExternalUrl(homepage)
        }}
        className="text-fg-body underline underline-offset-2 hover:text-fg"
      >
        {site}
      </a>
      {' · '}
      {t(`source.terms.${terms}`)}
    </p>
  )
}
