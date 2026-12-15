import { useTranslation } from 'react-i18next'

import { useFollowStatus } from '../../hooks/useFollowStatus'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useSetFollowing } from '../../hooks/useSetFollowing'
import type { FollowStatus, LayerRef } from '../../types'
import { consoleTitle } from '../../utils/consoleTitle'

interface SceneContextProps {
  layer: LayerRef
  layerName: string
  canControl: boolean
}

type Context = 'paused' | 'default' | 'onAir' | 'sceneLater' | 'songLater'

function contextOf(layer: LayerRef, follow: FollowStatus): Context {
  if (!follow.following) return 'paused'
  if (layer.scope === 'default') return 'default'
  const { obsScene, songId } = follow.moment
  const isOnAir =
    layer.scope === 'scene'
      ? layer.key === obsScene
      : songId !== null && layer.key === String(songId)
  if (isOnAir) return 'onAir'
  return layer.scope === 'song' ? 'songLater' : 'sceneLater'
}

/** Where the edits of the chosen scene go (the console now, later when it is on air, or nowhere while following is paused), the mixer they reach, Pause and Resume. */
export function SceneContext({
  layer,
  layerName,
  canControl,
}: SceneContextProps) {
  const { t } = useTranslation('mixing')
  const { data: follow } = useFollowStatus()
  const { status } = useMixingConsole()
  const setFollowing = useSetFollowing()
  if (!follow) return null
  const context = contextOf(layer, follow)

  return (
    <p
      data-testid="mixing-scene-context"
      data-context={context}
      className="flex min-h-6 flex-wrap items-center gap-x-2 text-sm text-fg-label"
    >
      <span>{t(`scenes.context.${context}`, { name: layerName })}</span>
      {status?.console && (
        <span data-testid="mixing-console-name" className="text-fg-hint">
          {consoleTitle(status.console, t)}
        </span>
      )}
      {canControl && (
        <button
          type="button"
          disabled={setFollowing.isPending}
          onClick={() => setFollowing.mutate(!follow.following)}
          data-testid="mixing-follow-toggle"
          className="rounded text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus pointer-coarse:py-2.5"
        >
          {follow.following ? t('follow.pause') : t('follow.resume')}
        </button>
      )}
    </p>
  )
}
