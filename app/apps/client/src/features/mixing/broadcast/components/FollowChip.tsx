import { useTranslation } from 'react-i18next'

import type { ChannelStatus, Follow } from '../types'

/** The next choice of a channel from the console, and of one from an input of this computer, which no console mutes. */
const NEXT: Record<Follow, Follow> = {
  console: 'alwaysOn',
  alwaysOn: 'alwaysOff',
  alwaysOff: 'console',
}
const OWN_NEXT: Record<Follow, Follow> = {
  ...NEXT,
  console: 'alwaysOff',
  alwaysOff: 'alwaysOn',
}

interface FollowChipProps {
  follow: Follow
  /** It comes from the console, so it can follow it. */
  isConsoles: boolean
  live: ChannelStatus | undefined
  name: string
  disabled: boolean
  onChange: (follow: Follow) => void
  testId: string
  dotTestId: string
}

/**
 * When a channel is on air: as the console has it ("Console"), always, or never; a tap moves to the next. Its dot
 * is filled in the on-air red while the channel is heard on the stream, hollow while it is not.
 */
export function FollowChip({
  follow,
  isConsoles,
  live,
  name,
  disabled,
  onChange,
  testId,
  dotTestId,
}: FollowChipProps) {
  const { t } = useTranslation('mixing')
  const label = t(`broadcast.strip.follow.${follow}`)
  const state = !live
    ? t('broadcast.strip.stopped')
    : live.onAir
      ? t('broadcast.strip.onAir')
      : live.consoleOpen || !isConsoles
        ? t('broadcast.strip.offAir')
        : t('broadcast.strip.consoleMuted')
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange((isConsoles ? NEXT : OWN_NEXT)[follow])}
      aria-label={t('broadcast.strip.followLabel', {
        name,
        follow: label,
        state,
      })}
      data-tooltip={state}
      data-testid={testId}
      data-follow={follow}
      className="flex h-7 min-w-0 items-center gap-1.5 rounded-md bg-field px-1.5 text-[11px] font-medium text-fg-label pointer-coarse:h-11 enabled:hover:bg-hover enabled:hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed"
    >
      <span
        aria-hidden="true"
        data-testid={dotTestId}
        data-on-air={live?.onAir ?? false}
        data-console-open={live?.consoleOpen ?? false}
        className={`h-2 w-2 shrink-0 rounded-full ${
          live?.onAir
            ? 'bg-live'
            : 'shadow-[inset_0_0_0_1.5px_var(--color-line-strong)]'
        }`}
      />
      <span className="truncate">
        {t(`broadcast.strip.followShort.${follow}`)}
      </span>
    </button>
  )
}
