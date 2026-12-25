import { useNavigate } from '@tanstack/react-router'
import { Loader2, RefreshCw, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSyncWaitingSongs } from '~/features/song-discovery'
import type { ActionMenuItem } from '~/ui/menu'
import { useHasPermission } from '~/ui/PermissionGate'

/**
 * What the songs page has under ⋯ on a phone, less used than Add and Download
 * songs beside it: the songs waiting for approval, and the songs' settings.
 */
export function useSongsPhoneMenu(): ActionMenuItem[] {
  const { t } = useTranslation(['sidebar', 'settings'])
  const navigate = useNavigate()
  const canSeeSettings = useHasPermission('settings.view')
  const { waitingCount, label, syncNow, isSyncing, isBlocked } =
    useSyncWaitingSongs()

  return [
    ...(waitingCount > 0
      ? [
          {
            id: 'sync-pending',
            label,
            icon: isSyncing ? (
              <Loader2 strokeWidth={1.5} className="animate-spin" />
            ) : (
              <RefreshCw strokeWidth={1.5} />
            ),
            onSelect: syncNow,
            disabled: isBlocked,
            testId: 'discover-sync-pending',
          },
        ]
      : []),
    ...(canSeeSettings
      ? [
          {
            id: 'settings',
            label: t('contextMenu.pageSettings', {
              section: t('settings:nav.items.songs'),
            }),
            icon: <Settings strokeWidth={1.5} />,
            onSelect: () => void navigate({ to: '/settings/songs' }),
            testId: 'songs-settings',
          },
        ]
      : []),
  ]
}
