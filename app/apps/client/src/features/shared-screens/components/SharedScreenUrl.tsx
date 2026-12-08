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
    <div className="flex flex-col gap-2">
      <input
        readOnly
        value={url}
        aria-label={t('sections.screens.share.linkLabel')}
        data-testid="share-screen-url"
        onFocus={(event) => event.currentTarget.select()}
        className="h-9 w-full min-w-0 rounded-[10px] bg-field px-3 text-base text-fg-body focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:text-sm"
      />
      <div className="flex gap-2">
        <Button
          variant="secondary"
          onClick={() => copy(url)}
          className="flex-1"
        >
          <Copy size={16} strokeWidth={1.5} />
          {t('sections.screens.share.copy')}
        </Button>
        <OpenLinkButton url={url} className="flex-1" />
      </div>
    </div>
  )
}
