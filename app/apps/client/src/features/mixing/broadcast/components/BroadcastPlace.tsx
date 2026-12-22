import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import { FeedState } from './FeedState'
import { LufsReadout } from './LufsReadout'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'
import { MixerTag } from '../../mixers/components/MixerTag'
import { useBroadcast, useBroadcastStatus } from '../hooks/useBroadcast'
import { useBroadcastAction } from '../hooks/useBroadcastAction'

const BROADCAST = ['broadcast'] as const

interface BroadcastPlaceProps {
  /** Opens the broadcast mix's desk. */
  onOpen: () => void
}

/**
 * The broadcast mix in Stream's column: switch it on or off, how loud the stream is now against its target, which
 * leg is on the air and whether its feed is read, and the way to its desk.
 */
export function BroadcastPlace({ onOpen }: BroadcastPlaceProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const saved = useBroadcast()
  const status = useBroadcastStatus()
  const enable = useBroadcastAction<{ enabled: boolean }>('broadcast_enable')
  const running = status.data?.running === true
  useMeterWatch(BROADCAST, null, running)
  const enabled = saved.data?.live.enabled ?? false
  const channels = saved.data?.config.channels.length ?? 0
  const mixFeed = status.data?.output?.feeds?.find((f) => f.id === 'mix')

  return (
    <section
      aria-labelledby="broadcast-place-title"
      className="flex flex-col gap-3"
      data-testid="mixing-place-broadcast"
    >
      <h2
        id="broadcast-place-title"
        className="flex flex-wrap items-center gap-2 text-base font-semibold text-fg"
      >
        {t('broadcast.title')}
        <MixerTag kind="virtual" />
      </h2>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4">
        <p className="max-w-3xl text-sm text-fg-label">
          {t('broadcast.place.description')}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-3">
            <Switch
              checked={enabled}
              disabled={!canControl || enable.isPending}
              onCheckedChange={(next) => enable.run({ enabled: next })}
              aria-labelledby="broadcast-enable-label"
              data-testid="broadcast-enable"
            />
            <span
              id="broadcast-enable-label"
              className="text-sm font-medium text-fg"
            >
              {t('broadcast.place.enable')}
            </span>
          </span>
          <span
            className="text-sm text-fg-hint"
            data-testid="broadcast-place-state"
          >
            {running
              ? t('broadcast.place.running', {
                  count: channels,
                  latency: Math.round(status.data?.latencyMs ?? 0),
                })
              : enabled
                ? (status.data?.problem ?? t('broadcast.place.stopped'))
                : t('broadcast.place.disabled')}
          </span>
        </div>
        {running && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <LufsReadout
              meter="s"
              label={t('broadcast.loudness.shortTerm')}
              target={status.data?.targetLufs ?? -16}
            />
            {mixFeed && <FeedState feed={mixFeed} />}
          </div>
        )}
        <button
          type="button"
          onClick={onOpen}
          data-testid="broadcast-open"
          className="-mx-2 flex min-h-11 items-center gap-1 self-start rounded-lg px-2 text-sm font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          {t('broadcast.place.open')}
          <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
