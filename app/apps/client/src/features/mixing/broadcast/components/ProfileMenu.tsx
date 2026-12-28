import { ChevronDown, ListChecks, ListRestart, Wand2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastSaved, BroadcastStatus } from '../types'
import { profileReason } from '../utils/profileReason'

interface ProfileMenuProps {
  saved: BroadcastSaved
  status: BroadcastStatus
  /** Opens the profiles themselves: which channels each has on air, and when. */
  onEdit: () => void
}

/** The profile on now and why ("By OBS scene: Sermon", "Heard: song", "Set by hand"); a press picks one, goes back to automatic, or opens them. */
export function ProfileMenu({ saved, status, onEdit }: ProfileMenuProps) {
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
      disabled: !canControl,
      onSelect: () => set.run({ profile: null }),
      testId: 'broadcast-profile-auto',
    },
    ...saved.config.profiles.map((profile) => ({
      id: profile.name,
      label: profile.name,
      icon: <ListRestart size={18} strokeWidth={1.5} />,
      active: manual === profile.name,
      disabled: !canControl,
      onSelect: () => set.run({ profile: profile.name }),
      testId: `broadcast-profile-${profile.name}`,
    })),
    {
      id: 'edit',
      label: t('broadcast.profile.edit'),
      description: t('virtual.controls.profiles'),
      icon: <ListChecks size={18} strokeWidth={1.5} />,
      onSelect: onEdit,
      testId: 'broadcast-open-profiles',
    },
  ]
  // Off, nothing says which is on: the one set by hand will be.
  const name = status.profile?.active ?? manual ?? t('broadcast.profile.none')
  const reason =
    !status.profile && manual
      ? t('broadcast.profile.manual')
      : profileReason(status, t)
  return (
    <ActionMenu
      label={t('broadcast.profile.label', { name, reason })}
      items={items}
      align="start"
      testId="broadcast-profile-menu"
      // As wide as its words, last in its row: it changes by itself during a service, and moves nothing.
      className="min-w-0"
    >
      <ListChecks
        aria-hidden="true"
        strokeWidth={1.5}
        className="h-4 w-4 shrink-0 @max-[36rem]:hidden"
      />
      <span
        className="min-w-0 truncate text-left"
        data-tooltip={`${name} · ${reason}`}
        data-testid="broadcast-profile"
      >
        <span className="text-fg">{name}</span>
        <span className="font-normal text-fg-hint @max-[36rem]:hidden">
          {' · '}
          {reason}
        </span>
      </span>
      <ChevronDown
        aria-hidden="true"
        strokeWidth={1.5}
        className="h-3.5 w-3.5 shrink-0 text-fg-hint"
      />
    </ActionMenu>
  )
}
