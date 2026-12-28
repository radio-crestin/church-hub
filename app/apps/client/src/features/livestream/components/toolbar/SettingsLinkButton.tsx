import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  type SettingsStatus,
  SettingsStatusDot,
  type SettingsSubpageDef,
} from '~/features/settings'

interface SettingsLinkButtonProps {
  subpage: SettingsSubpageDef
}

/** Opens one Live Stream settings page; shows the state of what it sets up. */
export function SettingsLinkButton({ subpage }: SettingsLinkButtonProps) {
  const { useStatus } = subpage
  return useStatus ? (
    <LinkWithStatus subpage={subpage} useStatus={useStatus} />
  ) : (
    <LinkButton subpage={subpage} />
  )
}

function LinkWithStatus({
  subpage,
  useStatus,
}: SettingsLinkButtonProps & {
  useStatus: NonNullable<SettingsSubpageDef['useStatus']>
}) {
  return <LinkButton subpage={subpage} status={useStatus()} />
}

function LinkButton({
  subpage,
  status,
}: SettingsLinkButtonProps & { status?: SettingsStatus }) {
  const { t } = useTranslation('livestream')
  const { icon: Icon } = subpage

  return (
    <Link
      to={subpage.to}
      data-testid={`livestream-${subpage.id}-settings`}
      className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-panel px-3 py-2.5 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
    >
      {Icon && (
        <Icon
          size={16}
          strokeWidth={1.5}
          className="shrink-0 text-fg-label"
          aria-hidden
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">
          {t(`settingsPages.${subpage.id}.button`)}
        </span>
        {status && (
          <span className="flex items-center gap-1.5 text-xs text-fg-hint">
            <SettingsStatusDot tone={status.tone} />
            <span className="truncate">{status.label}</span>
          </span>
        )}
      </span>
      <ChevronRight
        size={16}
        strokeWidth={1.5}
        className="shrink-0 text-fg-hint @5xl:hidden @7xl:block"
        aria-hidden
      />
    </Link>
  )
}
