import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PageHeader } from '~/ui/page'
import { SettingsSubpageRow } from './SettingsSubpageRow'
import { useSettingsVisibilityContext } from '../hooks/useSettingsVisibilityContext'
import { findItemById, getVisibleSubpages } from '../registry'

interface SettingsOverviewProps {
  /** The registry item whose subpages are listed. */
  itemId: string
  description?: string
  /** Buttons on the right of the title. */
  actions?: ReactNode
}

/**
 * A settings item's own page: the subpages the user may open, each with its
 * state.
 */
export function SettingsOverview({
  itemId,
  description,
  actions,
}: SettingsOverviewProps) {
  const { t } = useTranslation('settings')
  const ctx = useSettingsVisibilityContext()
  const item = findItemById(itemId)
  if (!item) throw new Error(`No settings item "${itemId}"`)

  return (
    <div className="flex flex-col gap-4" data-testid="settings-overview">
      <PageHeader
        title={t(item.labelKey)}
        description={description}
        actions={actions}
      />
      <nav
        aria-label={t('nav.subpages.label', { page: t(item.labelKey) })}
        className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel"
      >
        {getVisibleSubpages(item, ctx).map((subpage) => (
          <SettingsSubpageRow key={subpage.id} subpage={subpage} />
        ))}
      </nav>
    </div>
  )
}
