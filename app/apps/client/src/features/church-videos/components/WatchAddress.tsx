import { Code, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { openExternalUrl } from '~/features/livestream/utils'
import { Button } from '~/ui/button/Button'
import { AddressRow } from './AddressRow'
import { EmbedDialog } from './EmbedDialog'

interface WatchAddressProps {
  /** `<web app>/live/<id>`. */
  url: string
  hint: string
  /** The livestream's title, for the embed code; its church's page names it otherwise. */
  title?: string
}

/** A livestream's watch page: its address to copy, open or embed. */
export function WatchAddress({ url, hint, title }: WatchAddressProps) {
  const { t } = useTranslation('videos')
  const [embeds, setEmbeds] = useState(false)
  return (
    <>
      <AddressRow url={url} testId="watch-url">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => void openExternalUrl(url)}
          data-testid="watch-open"
        >
          <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
          {t('open')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setEmbeds(true)}
          data-testid="watch-embed"
        >
          <Code size={16} strokeWidth={1.5} aria-hidden />
          {t('embed.button')}
        </Button>
      </AddressRow>
      <p className="text-xs text-fg-hint">{hint}</p>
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
