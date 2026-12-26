import { useNavigate } from '@tanstack/react-router'
import { Download, Loader2, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { useSyncWaitingSongs } from '../hooks/useSyncWaitingSongs'

/**
 * Header entry point to the discovery screen, a plain secondary button; on a
 * phone a download icon. When songs wait for approval, a small button next to
 * it syncs them (with their count; on a phone it is in the ⋯ menu,
 * useSongsPhoneMenu). A check running shows only in the notifications.
 */
export function DiscoverButton() {
  const { t } = useTranslation('songDiscovery')
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const { waitingCount, label, syncNow, isSyncing, isBlocked } =
    useSyncWaitingSongs()
  const Icon = isPhone ? Download : Sparkles

  return (
    <div className="inline-flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={() => navigate({ to: '/songs/discover' })}
        data-tooltip={t('button.discover')}
        data-testid="songs-discover"
        className="inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover"
      >
        <Icon
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-fg-label max-md:text-fg"
          strokeWidth={1.5}
        />
        <span className={PHONE_BAR_LABEL}>{t('button.discover')}</span>
      </button>
      {waitingCount > 0 && !isPhone && (
        <button
          type="button"
          onClick={syncNow}
          disabled={isBlocked}
          data-testid="discover-sync-pending"
          data-tooltip={label}
          aria-label={label}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
        >
          {isSyncing ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          ) : (
            <Download className="h-4 w-4" strokeWidth={1.5} />
          )}
          <span className="tabular-nums">{waitingCount}</span>
        </button>
      )}
    </div>
  )
}
