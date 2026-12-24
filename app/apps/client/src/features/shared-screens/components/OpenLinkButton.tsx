import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { openExternalUrl } from '~/features/livestream/utils/openInBrowser'
import { Button } from '~/ui/button/Button'

interface OpenLinkButtonProps {
  url: string
  /** Icon only, for a row of small actions. */
  compact?: boolean
  className?: string
}

/** Opens a live link in a new browser tab, from the desktop app too. */
export function OpenLinkButton({
  url,
  compact = false,
  className,
}: OpenLinkButtonProps) {
  const { t } = useTranslation('settings')
  const label = t('sections.screens.share.open')
  return (
    <Button
      variant={compact ? 'ghost' : 'secondary'}
      size={compact ? 'icon' : undefined}
      className={className}
      onClick={() => void openExternalUrl(url)}
      aria-label={compact ? label : undefined}
      data-tooltip={label}
      data-testid="share-screen-open"
    >
      <ExternalLink
        size={compact ? 14 : 16}
        strokeWidth={compact ? 1.75 : 1.5}
      />
      {!compact && label}
    </Button>
  )
}
