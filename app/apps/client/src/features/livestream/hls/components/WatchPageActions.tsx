import { Code, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmbedDialog } from '~/features/church-videos'
import { PanelIconButton } from '../../components/stream-panel/PanelIconButton'
import { openExternalUrl } from '../../utils/openInBrowser'

/** Opens a livestream's watch page, or puts it on a website; dimmed with none. */
export function WatchPageActions({
  url,
  title,
}: {
  /** `<web app>/live/<id>`. */
  url: string | null
  /** The livestream's title, for the embed code; its church's page names it otherwise. */
  title?: string
}) {
  const { t } = useTranslation('videos')
  const [embeds, setEmbeds] = useState(false)
  return (
    <>
      <PanelIconButton
        icon={ExternalLink}
        label={t('open')}
        onClick={url ? () => void openExternalUrl(url) : undefined}
        testId="watch-open"
      />
      <PanelIconButton
        icon={Code}
        label={t('embed.button')}
        onClick={url ? () => setEmbeds(true) : undefined}
        testId="watch-embed"
      />
      {url && embeds && (
        <EmbedDialog
          title={title ?? t('watch.title')}
          embedUrl={url.replace('/live/', '/embed/')}
          onClose={() => setEmbeds(false)}
        />
      )}
    </>
  )
}
