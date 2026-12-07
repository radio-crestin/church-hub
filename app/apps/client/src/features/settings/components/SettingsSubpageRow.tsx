import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from './SettingsStatusDot'
import type { SettingsStatus, SettingsSubpageDef } from '../registry'

interface SettingsSubpageRowProps {
  subpage: SettingsSubpageDef
}

/**
 * A subpage's row on its overview: name, what it holds, its state (beside the
 * name on a wide screen, under it on a phone).
 */
export function SettingsSubpageRow({ subpage }: SettingsSubpageRowProps) {
  const { useStatus } = subpage
  return useStatus ? (
    <RowWithStatus subpage={subpage} useStatus={useStatus} />
  ) : (
    <Row subpage={subpage} />
  )
}

function RowWithStatus({
  subpage,
  useStatus,
}: SettingsSubpageRowProps & {
  useStatus: () => SettingsStatus | undefined
}) {
  return <Row subpage={subpage} status={useStatus()} />
}

function Row({
  subpage,
  status,
}: SettingsSubpageRowProps & { status?: SettingsStatus }) {
  const { t } = useTranslation()
  const { icon: Icon } = subpage

  return (
    <Link
      to={subpage.to}
      data-testid={`settings-overview-${subpage.id}`}
      className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
    >
      <span className="row-span-2 w-[18px] sm:row-span-1">
        {Icon && (
          <Icon
            size={18}
            strokeWidth={1.5}
            className="text-fg-label"
            aria-hidden
          />
        )}
      </span>
      <span className="col-start-2 min-w-0">
        <span className="block text-sm font-medium text-fg">
          {t(subpage.labelKey)}
        </span>
        {subpage.descriptionKey && (
          <span className="block text-xs text-fg-hint">
            {t(subpage.descriptionKey)}
          </span>
        )}
      </span>
      {status && (
        <span
          data-testid="settings-subpage-status"
          className="col-start-2 row-start-2 mt-1 flex min-w-0 items-center gap-1.5 text-xs text-fg-label sm:col-start-3 sm:row-start-1 sm:mt-0 sm:max-w-56"
        >
          <SettingsStatusDot tone={status.tone} />
          <span className="truncate">{status.label}</span>
        </span>
      )}
      <ChevronRight
        size={16}
        strokeWidth={1.5}
        className="col-start-3 row-span-2 row-start-1 text-fg-hint sm:col-start-4 sm:row-span-1"
        aria-hidden
      />
    </Link>
  )
}
