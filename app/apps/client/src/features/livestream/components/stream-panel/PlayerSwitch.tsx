import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useLiveUpload } from '../../hls'

export const PLAYERS = ['youtube', 'hls'] as const
type Player = (typeof PLAYERS)[number]

/** Whose link is shown and shared; a triangle marks the web's while its upload fails. */
export function PlayerSwitch({
  value,
  onChange,
}: {
  value: Player
  onChange: (player: Player) => void
}) {
  const { t } = useTranslation('livestream')
  const upload = useLiveUpload()
  const names = { youtube: 'YouTube', hls: t('player.hls') }

  return (
    <div
      role="radiogroup"
      aria-label={t('player.label')}
      data-testid="player-switch"
      className="flex shrink-0 gap-0.5 rounded-lg bg-field p-0.5"
    >
      {PLAYERS.map((player) => (
        <button
          key={player}
          type="button"
          role="radio"
          aria-checked={player === value}
          data-testid={`player-${player}`}
          onClick={() => onChange(player)}
          className={`relative h-7 rounded-md px-3 @max-[360px]:px-2 @max-[300px]:px-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:h-11 ${
            player === value
              ? 'bg-panel text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
              : 'text-fg-label hover:text-fg'
          }`}
        >
          {names[player]}
          {player === 'hls' && (upload?.lastError || upload?.watchProblem) && (
            <TriangleAlert
              role="img"
              aria-label={t('player.hasProblem')}
              className="absolute right-0.5 top-0.5 size-3 text-warning"
            />
          )}
        </button>
      ))}
    </div>
  )
}
