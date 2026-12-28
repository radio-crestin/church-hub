import { useLocation } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { SettingsNavItem } from './SettingsNavItem'
import { SettingsStatusDot } from './SettingsStatusDot'
import {
  isAtOrBelow,
  type SettingsNavItemDef,
  type SettingsStatus,
  type SettingsSubpageDef,
} from '../registry'

/**
 * A settings rail item with pages under it: its row, which opens their
 * overview, and the subpages nested below it, shown while it or one of them is
 * open; the chevron folds them away or brings them back.
 */
export function SettingsNavSubpages({ item }: { item: SettingsNavItemDef }) {
  const { t } = useTranslation('settings')
  const { pathname } = useLocation()
  const listId = useId()
  const isWithin = isAtOrBelow(pathname, item.to)
  const [chosen, setChosen] = useState<boolean>()
  const isOpen = chosen ?? isWithin
  const label = t(item.labelKey)

  // Opening the item or one of its pages shows its subpages again.
  useEffectOnChange(() => setChosen(undefined), [isWithin])

  return (
    <div>
      <div className="flex items-center gap-0.5">
        <SettingsNavItem icon={item.icon} label={label} to={item.to} exact />
        <button
          type="button"
          onClick={() => setChosen(!isOpen)}
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-label={t(isOpen ? 'nav.subpages.hide' : 'nav.subpages.show', {
            page: label,
          })}
          data-testid={`settings-subpages-toggle-${item.id}`}
          className="flex h-8 touch:h-11 touch:w-11 w-8 shrink-0 items-center justify-center rounded-lg text-fg-hint transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            className={isOpen ? 'rotate-180' : ''}
            aria-hidden
          />
        </button>
      </div>
      {isOpen && (
        <div
          id={listId}
          data-testid={`settings-subpages-${item.id}`}
          className="ml-4 mt-0.5 space-y-0.5 border-l border-line pl-2"
        >
          {item.subpages?.map((subpage) => (
            <SubpageNavItem key={subpage.id} subpage={subpage} />
          ))}
        </div>
      )}
    </div>
  )
}

function SubpageNavItem({ subpage }: { subpage: SettingsSubpageDef }) {
  const { t } = useTranslation()

  return (
    <SettingsNavItem
      label={t(subpage.labelKey)}
      to={subpage.to}
      testId={`settings-subpage-${subpage.id}`}
      trailing={
        subpage.useStatus && <SubpageStatus useStatus={subpage.useStatus} />
      }
    />
  )
}

function SubpageStatus({
  useStatus,
}: {
  useStatus: () => SettingsStatus | undefined
}) {
  const status = useStatus()
  if (!status) return null

  // Relative: the sr-only label is absolute, and without a box of its own it
  // escapes the rail's scrolling and makes the window itself scroll.
  return (
    <span data-tooltip={status.label} className="relative flex items-center">
      <SettingsStatusDot tone={status.tone} />
      <span className="sr-only">{status.label}</span>
    </span>
  )
}
