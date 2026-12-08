import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { OpenLinkButton } from './OpenLinkButton'
import { useCopyLink } from '../hooks/useCopyLink'

/** A live link as text, to select, copy or open in a new tab. */
export function SharedScreenUrl({ url }: { url: string }) {
  const { t } = useTranslation('settings')
  const copy = useCopyLink()
  return (
    <div className="flex gap-2">
      <input
        readOnly
        value={url}
        aria-label={t('sections.screens.share.linkLabel')}
        data-testid="share-screen-url"
        onFocus={(event) => event.currentTarget.select()}
        className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-field text-base md:text-sm text-fg border border-line"
      />
      <Button variant="secondary" onClick={() => copy(url)}>
        <Copy size={16} strokeWidth={1.5} />
        {t('sections.screens.share.copy')}
      </Button>
      <OpenLinkButton url={url} />
    </div>
  )
}
