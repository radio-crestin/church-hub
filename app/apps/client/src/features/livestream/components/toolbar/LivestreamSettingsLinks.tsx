import { ChevronDown, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  findItemById,
  SettingsStatusDot,
  type SettingsSubpageDef,
} from '~/features/settings'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { SettingsLinkButton } from './SettingsLinkButton'

/** What a broadcast needs; the cameras' timing, which has no state, is only in Settings. */
const SUBPAGES: SettingsSubpageDef[] = (
  findItemById('livestream')?.subpages ?? []
).filter(({ useStatus }) => useStatus)

/**
 * One button per Live Stream settings page (Settings › Live Stream › …) that
 * has a state, which it shows. A phone keeps them folded under one row,
 * so the scenes come first.
 */
export function LivestreamSettingsLinks() {
  const { t } = useTranslation('livestream')
  const isPhone = !useMediaQuery('(min-width: 1024px)')
  const [isOpen, setIsOpen] = useState(false)
  const isShown = !isPhone || isOpen

  return (
    <nav
      aria-label={t('settingsPages.navLabel')}
      className="@container shrink-0"
    >
      {isPhone && (
        <button
          type="button"
          data-testid="livestream-settings-toggle"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
          className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel px-3 py-2.5 touch:min-h-11 text-left hover:bg-hover"
        >
          <Settings2
            size={16}
            strokeWidth={1.5}
            className="shrink-0 text-fg-label"
            aria-hidden
          />
          <span className="text-sm font-medium text-fg">
            {t('settingsPages.railGroup')}
          </span>
          <span className="flex min-w-0 flex-1 items-center justify-end gap-3 overflow-hidden text-xs text-fg-label">
            {SUBPAGES.map((subpage) => (
              <FoldedLink key={subpage.id} subpage={subpage} />
            ))}
          </span>
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            className={`shrink-0 text-fg-hint transition-transform ${isOpen ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>
      )}
      {isShown && (
        // All in one row where they fit, the last one (HLS) the narrowest;
        // else at most three, the last row's sharing its whole width.
        <div
          data-testid="stream-settings-links"
          className="mt-2 flex flex-wrap gap-2 *:min-w-60 *:grow *:basis-[30%] lg:mt-0 @5xl:flex-nowrap @5xl:*:min-w-0 @5xl:*:basis-0 @5xl:*:last:grow-[0.85]"
        >
          {SUBPAGES.map((subpage) => (
            <SettingsLinkButton key={subpage.id} subpage={subpage} />
          ))}
        </div>
      )}
    </nav>
  )
}

/** A settings page in the folded row: its icon and its state's dot. */
function FoldedLink({ subpage }: { subpage: SettingsSubpageDef }) {
  const { t } = useTranslation()
  const { icon: Icon, useStatus } = subpage

  return (
    <span
      data-tooltip={t(subpage.labelKey)}
      className="flex shrink-0 items-center gap-1"
    >
      {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden />}
      {useStatus && <FoldedStatus useStatus={useStatus} />}
    </span>
  )
}

function FoldedStatus({
  useStatus,
}: {
  useStatus: NonNullable<SettingsSubpageDef['useStatus']>
}) {
  const status = useStatus()
  return status ? <SettingsStatusDot tone={status.tone} /> : null
}
