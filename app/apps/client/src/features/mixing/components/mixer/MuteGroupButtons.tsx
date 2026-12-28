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
 * group mutes its strips; each names the strips it holds (each strip's
 * `grp/mute`) on hover and to a screen reader.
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

  return (
    <div
      role="group"
      aria-label={t('mixer.muteGroups.label')}
      data-testid="mixing-mute-groups"
      className="flex items-center gap-x-2 max-md:w-full"
    >
      <span className="text-xs font-medium whitespace-nowrap text-fg-label">
        <span className="md:max-[90rem]:hidden">
          {t('mixer.muteGroups.label')}
        </span>
        <span className="hidden md:max-[90rem]:inline">
          {t('mixer.muteGroups.short')}
        </span>
      </span>
      <div className="flex gap-0.5 max-md:flex-1">
        {groups.map(({ info, number }) => {
          const muting = info.value === true
          const names = (members.get(number) ?? [])
            .map((s) => s.name || s.id)
            .join(', ')
          const holds = names
            ? t('mixer.muteGroups.members', { number, names })
            : t('mixer.muteGroups.none', { number })
          return (
            <button
              key={info.address}
              type="button"
              aria-pressed={muting}
              aria-label={t('mixer.muteGroups.button', { number })}
              aria-description={holds}
              data-tooltip={holds}
              disabled={disabled || info.readonly}
              onClick={() =>
                onWrite({
                  target: info.target,
                  param: info.param,
                  value: !muting,
                })
              }
              data-testid={`mixing-mute-group-${number}`}
              className={`h-8 min-w-7 rounded-md px-1.5 text-sm font-medium tabular-nums transition-colors max-md:min-w-0 max-md:flex-1 pointer-coarse:h-11 md:pointer-coarse:min-w-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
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
    </div>
  )
}
