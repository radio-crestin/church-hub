import { Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastStatus } from '../types'
import { clockText } from '../utils/clockText'

/** While a recording plays into the mix in place of the console (a rehearsal): which one, how far, and Stop. */
export function PlaybackBar({
  playback,
}: {
  playback: BroadcastStatus['playback']
}) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const stop = useBroadcastAction<Record<string, never>>('broadcast_play_stop')
  if (!playback) return null
  return (
    <section
      aria-label={t('broadcast.playback.title')}
      data-testid="broadcast-playback"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-panel px-4 py-2 text-sm"
    >
      <span className="min-w-0 flex-1 truncate text-fg">
        {t('broadcast.playback.playing', { name: playback.name })}
      </span>
      <span className="tabular-nums text-fg-hint">
        {clockText(playback.positionS)} / {clockText(playback.durationS)}
      </span>
      <Button
        variant="secondary"
        size="sm"
        disabled={!canControl || stop.isPending}
        onClick={() => stop.run({})}
        data-testid="broadcast-playback-stop"
      >
        <Square size={14} strokeWidth={1.5} aria-hidden="true" />
        {t('broadcast.playback.stop')}
      </Button>
    </section>
  )
}
