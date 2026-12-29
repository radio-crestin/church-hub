import { Link, useNavigate } from '@tanstack/react-router'
import { Radio } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsOverview } from '~/features/settings'
import { useIsPhone } from '~/hooks/useIsPhone'
import { usePermissions } from '~/provider/permissions-provider'
import { LivestreamGuideButton } from '../guide/LivestreamGuideButton'
import { LivestreamPhoneMenu } from '../guide/LivestreamPhoneMenu'

/** Settings › Live Stream: its settings pages, each with its state. */
export function LivestreamSettingsOverview() {
  const { t } = useTranslation('livestream')
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  // Who only mixes is here for the cameras.
  const canOpenPage = usePermissions().hasPermission('livestream.use')

  return (
    <SettingsOverview
      itemId="livestream"
      actions={
        isPhone ? (
          <LivestreamPhoneMenu
            items={
              canOpenPage
                ? [
                    {
                      id: 'open-page',
                      label: t('settingsPages.openPage'),
                      icon: <Radio strokeWidth={1.5} />,
                      onSelect: () => void navigate({ to: '/livestream' }),
                      testId: 'livestream-settings-open-page',
                    },
                  ]
                : []
            }
          />
        ) : (
          <>
            <LivestreamGuideButton />
            {canOpenPage && (
              <Link
                to="/livestream"
                data-testid="livestream-settings-open-page"
                className="inline-flex h-8 touch:h-11 items-center gap-2 rounded-lg bg-transparent px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Radio size={16} strokeWidth={1.5} aria-hidden />
                {t('settingsPages.openPage')}
              </Link>
            )}
          </>
        )
      }
    />
  )
}
