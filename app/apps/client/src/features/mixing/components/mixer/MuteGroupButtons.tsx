import { useTranslation } from 'react-i18next'

import { useConsoleSection } from '../../routing-fx/hooks/useConsoleSection'
import type { MixState, MixValue } from '../../types'
import { groupMembers } from '../../utils/groupMembers'

interface MuteGroupButtonsProps {
  mix: MixState
  disabled?: boolean
  onWrite: (value: MixValue) => void
}

const SECTION = ['config/mute'] as const
const GROUP = /^\/config\/mute\/(\d+)$/

/**
 * The console's mute groups (X Air 4, X32 6) as buttons, pressed while a
 * group mutes its strips, and a quiet line naming the strips each group
 * holds (each strip's `grp/mute`).
 */
export function MuteGroupButtons({
  mix,
  disabled,
  onWrite,
}: MuteGroupButtonsProps) {
  const { t } = useTranslation('mixing')
  const { data } = useConsoleSection(SECTION)
  const groups = (data ?? []).flatMap((info) => {
    const number = Number(GROUP.exec(info.address)?.[1])
    return number ? [{ info, number }] : []
  })
  if (groups.length === 0) return null
  const members = groupMembers(mix, (strip) => strip.muteGroups)
  const named = groups.flatMap(({ number }) => {
    const strips = members.get(number) ?? []
    return strips.length > 0
      ? [
          t('mixer.muteGroups.members', {
            number,
            names: strips.map((s) => s.name || s.id).join(', '),
          }),
        ]
      : []
  })

  return (
    <div
      role="group"
      aria-label={t('mixer.muteGroups.label')}
      data-testid="mixing-mute-groups"
      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
    >
      <span className="text-xs font-medium text-fg-label">
        {t('mixer.muteGroups.label')}
      </span>
      <div className="flex gap-1">
        {groups.map(({ info, number }) => {
          const muting = info.value === true
          const names = (members.get(number) ?? [])
            .map((s) => s.name || s.id)
            .join(', ')
          return (
            <button
              key={info.address}
              type="button"
              aria-pressed={muting}
              aria-label={t('mixer.muteGroups.button', { number })}
              title={
                names
                  ? t('mixer.muteGroups.members', { number, names })
                  : t('mixer.muteGroups.none', { number })
              }
              disabled={disabled || info.readonly}
              onClick={() =>
                onWrite({
                  target: info.target,
                  param: info.param,
                  value: !muting,
                })
              }
              data-testid={`mixing-mute-group-${number}`}
              className={`h-8 min-w-8 rounded-md px-2 text-sm font-medium tabular-nums transition-colors pointer-coarse:h-11 pointer-coarse:min-w-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                muting
                  ? 'bg-fg text-app'
                  : 'bg-field text-fg-label enabled:hover:bg-hover enabled:hover:text-fg'
              }`}
            >
              {number}
            </button>
          )
        })}
      </div>
      <p
        className="min-w-0 truncate text-xs text-fg-hint"
        data-testid="mixing-mute-groups-members"
      >
        {named.length > 0 ? named.join(' · ') : t('mixer.muteGroups.empty')}
      </p>
    </div>
  )
}
