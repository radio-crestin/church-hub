import { Code, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmbedDialog } from '~/features/church-videos'
import { LinkField } from '../../components/stream-panel/LinkField'
import { RowIconButton } from '../../components/stream-panel/RowIconButton'
import { openExternalUrl } from '../../utils/openInBrowser'

/** A livestream's watch page: its address to copy, open or embed. */
export function WatchPageLink({
  url,
  title,
}: {
  /** `<web app>/live/<id>`. */
  url: string
  /** The livestream's title, for the embed code; its church's page names it otherwise. */
  title?: string
}) {
  const { t } = useTranslation('videos')
  const [embeds, setEmbeds] = useState(false)
  return (
    <>
      <LinkField
        url={url}
        onCopy={() => navigator.clipboard.writeText(url)}
        copyLabel={t('copyLink')}
        tooltip={t('watch.liveHint')}
        testId="watch-url"
      />
      <RowIconButton
        icon={ExternalLink}
        label={t('open')}
        onClick={() => void openExternalUrl(url)}
        testId="watch-open"
      />
      <RowIconButton
        icon={Code}
        label={t('embed.button')}
        onClick={() => setEmbeds(true)}
        testId="watch-embed"
      />
      {embeds && (
        <EmbedDialog
          title={title ?? t('watch.title')}
          embedUrl={url.replace('/live/', '/embed/')}
          onClose={() => setEmbeds(false)}
        />
      )}
    </>
  )
}
