import { Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useConsoleSection } from '../../routing-fx/hooks/useConsoleSection'
import type { MixState, MixValue } from '../../types'
import { groupMembers } from '../../utils/groupMembers'
import { MUTE_LOOK } from '../strip/muteLook'

interface MuteGroupsProps {
  mix: MixState
  disabled?: boolean
  onWrite: (value: MixValue) => void
}

const SECTION = ['config/mute'] as const
const GROUP = /^\/config\/mute\/(\d+)$/

/**
 * The console's mute groups (X Air 4, X32 6), beside its DCAs: one button
 * each, with the strips it holds (each strip's `grp/mute`), pressed while the
 * group mutes them.
 */
export function MuteGroups({ mix, disabled, onWrite }: MuteGroupsProps) {
  const { t } = useTranslation('mixing')
  const { data } = useConsoleSection(SECTION)
  const groups = (data ?? []).flatMap((info) => {
    const number = Number(GROUP.exec(info.address)?.[1])
    return number ? [{ info, number }] : []
  })
  if (groups.length === 0) return null
  const members = groupMembers(mix, (strip) => strip.muteGroups)

  return (
    <section
      aria-label={t('mixer.muteGroups.label')}
      data-testid="mixing-mute-groups"
      className="flex max-h-full w-52 shrink-0 flex-col gap-1.5 self-start overflow-y-auto rounded-lg border border-line bg-panel p-2 scrollbar-thin"
    >
      <h3 className="px-1 text-xs font-semibold text-fg">
        {t('mixer.muteGroups.label')}
      </h3>
      <p className="px-1 pb-0.5 text-xs text-fg-hint">
        {t('mixer.muteGroups.info')}
      </p>
      {groups.map(({ info, number }) => {
        const muting = info.value === true
        const Icon = muting ? VolumeX : Volume2
        const names = (members.get(number) ?? [])
          .map((strip) => strip.name || strip.id)
          .join(', ')
        const holds = names || t('mixer.muteGroups.none')
        return (
          <button
            key={info.address}
            type="button"
            aria-pressed={muting}
            aria-label={t('mixer.muteGroups.button', { number })}
            aria-description={holds}
            data-tooltip={names || undefined}
            disabled={disabled || info.readonly}
            onClick={() =>
              onWrite({
                target: info.target,
                param: info.param,
                value: !muting,
              })
            }
            data-testid={`mixing-mute-group-${number}`}
            className={`flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm font-medium transition-colors pointer-coarse:h-11 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 ${
              muting
                ? MUTE_LOOK.muted
                : `${MUTE_LOOK.open} enabled:hover:bg-hover enabled:hover:text-fg`
            }`}
          >
            <Icon
              aria-hidden="true"
              strokeWidth={1.75}
              className="h-3.5 w-3.5 shrink-0"
            />
            <span className="tabular-nums">{number}</span>
            <span className="min-w-0 flex-1 truncate text-xs font-normal">
              {holds}
            </span>
          </button>
        )
      })}
    </section>
  )
}
