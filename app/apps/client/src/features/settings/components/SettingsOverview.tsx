import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PageHeader } from '~/ui/page'
import { SettingsSubpageRow } from './SettingsSubpageRow'
import { useSettingsVisibilityContext } from '../hooks/useSettingsVisibilityContext'
import { findItemById, getVisibleSubpages } from '../registry'

interface SettingsOverviewProps {
  /** The registry item whose subpages are listed. */
  itemId: string
  /** Buttons on the right of the title. */
  actions?: ReactNode
}

/**
 * A settings item's own page: the subpages the user may open, each with its
 * state, under their groups' names where the item has groups.
 */
export function SettingsOverview({ itemId, actions }: SettingsOverviewProps) {
  const { t } = useTranslation('settings')
  const ctx = useSettingsVisibilityContext()
  const item = findItemById(itemId)
  if (!item) throw new Error(`No settings item "${itemId}"`)

  const subpages = getVisibleSubpages(item, ctx)
  const groupKeys = [...new Set(subpages.map((subpage) => subpage.groupKey))]

  return (
    <div className="flex flex-col gap-4" data-testid="settings-overview">
      <PageHeader title={t(item.labelKey)} actions={actions} />
      <nav
        aria-label={t('nav.subpages.label', { page: t(item.labelKey) })}
        className="flex flex-col gap-5"
      >
        {groupKeys.map((groupKey) => (
          <section key={groupKey ?? ''}>
            {groupKey && (
              <h2 className="mb-1.5 px-1 text-[13px] font-medium text-fg-label">
                {t(groupKey)}
              </h2>
            )}
            <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
              {subpages
                .filter((subpage) => subpage.groupKey === groupKey)
                .map((subpage) => (
                  <SettingsSubpageRow key={subpage.id} subpage={subpage} />
                ))}
            </div>
          </section>
        ))}
      </nav>
    </div>
  )
}
