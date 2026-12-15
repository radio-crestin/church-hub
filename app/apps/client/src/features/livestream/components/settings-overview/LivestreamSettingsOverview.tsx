import { Link } from '@tanstack/react-router'
import { Radio } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsOverview } from '~/features/settings'
import { LivestreamGuideButton } from '../guide/LivestreamGuideButton'

/** Settings › Live Stream: its settings pages, each with its state. */
export function LivestreamSettingsOverview() {
  const { t } = useTranslation('livestream')

  return (
    <SettingsOverview
      itemId="livestream"
      description={t('settingsPages.overview.description')}
      actions={
        <>
          <LivestreamGuideButton />
          <Link
            to="/livestream"
            data-testid="livestream-settings-open-page"
            className="inline-flex h-8 touch:h-11 items-center gap-2 rounded-lg bg-transparent px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Radio size={16} strokeWidth={1.5} aria-hidden />
            {t('settingsPages.openPage')}
          </Link>
        </>
      }
    />
  )
}
