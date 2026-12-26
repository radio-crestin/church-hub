import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { LayerName } from './mixes/LayerName'
import { DEFAULT_LAYER } from '../constants'
import { useFollowStatus } from '../hooks/useFollowStatus'
import { useMixingConsole } from '../hooks/useMixingConsole'
import { useSetFollowing } from '../hooks/useSetFollowing'
import type { LayerRef } from '../types'
import { consoleTitle } from '../utils/consoleTitle'

/**
 * What the mixer is doing, always in view: following the service (and the mix
 * in charge now), paused, or why it isn't connected; Pause and Resume.
 */
interface MixingStateBarProps {
  /** Opens the Mixes tab on the mix in charge, to review what it sets. */
  onOpenLayer: (layer: LayerRef) => void
}

export function MixingStateBar({ onOpenLayer }: MixingStateBarProps) {
  const { t } = useTranslation('mixing')
  const { status, canControl } = useMixingConsole()
  const { data: follow } = useFollowStatus()
  const setFollowing = useSetFollowing()
  const state = status?.state ?? 'disconnected'
  const isConnected = state === 'connected'
  const showsFollow = isConnected && follow !== undefined
  const winning = follow?.activeLayers.at(-1) ?? DEFAULT_LAYER
  const isHealthy = isConnected && (!follow || follow.following)

  return (
    <div
      data-testid="mixing-state-bar"
      data-state={state}
      data-follow={showsFollow ? follow.state : undefined}
      className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-line bg-panel py-1 pl-3 pr-1 text-sm"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${isHealthy ? 'bg-ok' : 'bg-fg-hint'}`}
      />
      <p className="min-w-0 flex-1 truncate pointer-coarse:leading-11">
        <span className="font-medium text-fg">
          {showsFollow ? t(`follow.${follow.state}`) : t(`state.${state}`)}
        </span>
        {showsFollow && follow.following && (
          <>
            {' · '}
            <button
              type="button"
              onClick={() => onOpenLayer(winning)}
              aria-label={t('follow.review')}
              data-testid="mixing-mix-in-charge"
              className="relative rounded text-fg-label underline after:absolute after:-inset-y-3 after:-inset-x-1 decoration-line-strong underline-offset-4 hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
            >
              <LayerName layer={winning} />
            </button>
          </>
        )}
        {status?.console && (
          <span className="text-fg-hint">
            {' · '}
            {consoleTitle(status.console, t)}
          </span>
        )}
      </p>
      {showsFollow && canControl && (
        <Button
          variant="secondary"
          size="sm"
          disabled={setFollowing.isPending}
          onClick={() => setFollowing.mutate(!follow.following)}
          data-testid="mixing-follow-toggle"
          className="pointer-coarse:h-11"
        >
          {follow.following ? t('follow.pause') : t('follow.resume')}
        </Button>
      )}
    </div>
  )
}
