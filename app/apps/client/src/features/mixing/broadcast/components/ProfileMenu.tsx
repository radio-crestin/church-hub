import { ListRestart, Wand2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastSaved, BroadcastStatus } from '../types'
import { profileReason } from '../utils/profileReason'

interface ProfileMenuProps {
  saved: BroadcastSaved
  status: BroadcastStatus
}

/** The profile on now and why ("By OBS scene: Sermon", "Heard: song", "Set by hand"), with a menu to pick one or go back to automatic. */
export function ProfileMenu({ saved, status }: ProfileMenuProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const set = useBroadcastAction<{ profile: string | null }>(
    'broadcast_profile_set',
  )
  const manual = saved.live.manualProfile
  const items: ActionMenuItem[] = [
    {
      id: 'auto',
      label: t('broadcast.profile.auto'),
      icon: <Wand2 size={18} strokeWidth={1.5} />,
      active: manual === null,
      onSelect: () => set.run({ profile: null }),
      testId: 'broadcast-profile-auto',
    },
    ...saved.config.profiles.map((profile) => ({
      id: profile.name,
      label: profile.name,
      icon: <ListRestart size={18} strokeWidth={1.5} />,
      active: manual === profile.name,
      onSelect: () => set.run({ profile: profile.name }),
      testId: `broadcast-profile-${profile.name}`,
    })),
  ]
  return (
    <span
      // As wide whatever it says: it changes by itself during a service, and nothing beside it may move.
      className="flex w-52 min-w-0 items-center gap-1 text-sm max-md:w-auto max-md:flex-1"
      data-testid="broadcast-profile"
    >
      <span
        className="min-w-0 truncate max-md:flex-1"
        data-tooltip={`${status.profile?.active ?? t('broadcast.profile.none')} · ${profileReason(status, t)}`}
      >
        <span className="font-medium text-fg">
          {status.profile?.active ?? t('broadcast.profile.none')}
        </span>
        <span className="text-fg-hint">
          {' · '}
          {profileReason(status, t)}
        </span>
      </span>
      {canControl && (
        <ActionMenu
          size="compact"
          label={t('broadcast.profile.choose')}
          items={items}
          testId="broadcast-profile-menu"
        />
      )}
    </span>
  )
}
