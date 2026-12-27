import { Link } from '@tanstack/react-router'
import { ChevronRight, FlaskConical, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { DemoBadge } from './DemoBadge'
import { mixerPlace } from './mixerPlace'
import { useSavedConsoleActions } from '../../hooks/useSavedConsoleActions'
import type { Mixer } from '../types'

interface MixerListRowProps {
  mixer: Mixer
  /** The mixer in use is being connected now. */
  isConnecting: boolean
  canSetup: boolean
}

/** One mixer in the list: the row opens its page; one not in use connects from here. */
export function MixerListRow({
  mixer,
  isConnecting,
  canSetup,
}: MixerListRowProps) {
  const { t } = useTranslation('mixing')
  const { connect } = useSavedConsoleActions()
  const isDemo = mixer.console?.kind === 'practice'
  const Icon = isDemo ? FlaskConical : SlidersHorizontal

  return (
    <li
      data-testid={`mixer-row-${mixer.id}`}
      data-active={mixer.active}
      className="relative flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-hover"
    >
      <Icon
        size={18}
        strokeWidth={1.5}
        className="shrink-0 text-fg-label"
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <Link
            to="/settings/mixing/devices/$mixerId"
            params={{ mixerId: mixer.id }}
            className="truncate text-sm font-medium text-fg after:absolute after:inset-0 focus:outline-none focus-visible:after:ring-1 focus-visible:after:ring-inset focus-visible:after:ring-focus"
          >
            {mixer.name}
          </Link>
          {isDemo && <DemoBadge />}
        </span>
        <span className="block truncate text-xs tabular-nums text-fg-hint">
          {mixerPlace(mixer, t)}
        </span>
      </span>
      {mixer.active ? (
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-fg-label">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${mixer.connected ? 'bg-ok' : 'bg-fg-hint'}`}
          />
          {t(
            mixer.connected
              ? 'mixers.connected'
              : isConnecting
                ? 'state.connecting'
                : 'mixers.chosen',
          )}
        </span>
      ) : (
        canSetup && (
          <Button
            variant="secondary"
            size="sm"
            className="relative z-10"
            disabled={connect.isPending}
            aria-label={t('mixers.connectLabel', { name: mixer.name })}
            onClick={() => connect.mutate(mixer.id)}
            data-testid={`mixer-row-${mixer.id}-connect`}
          >
            {t('mixers.connect')}
          </Button>
        )
      )}
      <ChevronRight
        size={16}
        strokeWidth={1.5}
        className="shrink-0 text-fg-hint"
        aria-hidden
      />
    </li>
  )
}
