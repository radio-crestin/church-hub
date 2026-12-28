import { useTranslation } from 'react-i18next'

import { MonitorMixRow } from './MonitorMixRow'
import { MonitorRoutePlan } from './MonitorRoutePlan'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useStreamSource } from '../../mixers/hooks/useStreamSource'
import { targetLabel } from '../../utils/targetLabel'
import type { useMonitorRouting } from '../hooks/useMonitorRouting'
import type { MonitorMix } from '../types'

const usbText = (channels: number[]) =>
  channels.length === 2 && channels[1] === (channels[0] as number) + 1
    ? `${channels[0]}-${channels[1]}`
    : channels.join(', ')

const ACTION =
  'h-11 shrink-0 rounded-lg px-3 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-50'

interface MonitorConsoleMixProps {
  mix: MonitorMix
  /** The console lost the routing Church Hub gave it (a scene loaded). */
  isLost: boolean
  isHeard: boolean
  listeners: number
  onToggle: () => void
  routing: ReturnType<typeof useMonitorRouting>
  canControl: boolean
}

/** One of the console's mixes, by who hears it: Main is the hall, a bus the monitor it is named after. One that doesn't reach the computer over USB yet is set up here, after what changes on the mixer is shown. */
export function MonitorConsoleMix({
  mix,
  isLost,
  isHeard,
  listeners,
  onToggle,
  routing,
  canControl,
}: MonitorConsoleMixProps) {
  const { t } = useTranslation('mixing')
  const { mix: state } = useMixingConsole()
  const stream = useStreamSource()
  const isHall = mix.mix.kind === 'main'
  const label = isHall ? t('monitor.hall') : targetLabel(mix.mix, state, t)
  const isReady = mix.usbChannels.length > 0
  const what = isHall
    ? t(stream === 'console' ? 'monitor.hallAndStreamHint' : 'monitor.hallHint')
    : mix.mix.kind === 'bus'
      ? t('strip.bus', { number: mix.mix.number })
      : null
  const where = isLost
    ? t('monitor.lost')
    : isReady
      ? t('monitor.usb', { channels: usbText(mix.usbChannels) })
      : t('monitor.notOnUsb')

  return (
    <MonitorMixRow
      mixKey={mix.mixKey}
      label={label}
      hint={[what, where].filter((text) => text && text !== label).join(' · ')}
      playable={isReady}
      active={isHeard}
      listeners={listeners}
      onListen={onToggle}
      actions={
        canControl &&
        (isReady ? (
          mix.held && (
            <button
              type="button"
              onClick={() => {
                if (isHeard) onToggle()
                routing.release(mix.mix)
              }}
              disabled={routing.releasing}
              aria-label={t('monitor.releaseLabel', { name: label })}
              data-testid={`monitor-release-${mix.mixKey}`}
              className={ACTION}
            >
              {t('monitor.release')}
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={() => routing.planRoute(mix.mix)}
            disabled={routing.planningKey !== null}
            aria-label={t('monitor.routeLabel', { name: label })}
            data-testid={`monitor-route-${mix.mixKey}`}
            className={`${ACTION} bg-field`}
          >
            {t('monitor.route')}
          </button>
        ))
      }
    >
      {routing.plan?.plan.mixKey === mix.mixKey && (
        <MonitorRoutePlan
          plan={routing.plan.plan}
          applying={routing.applying}
          onApply={() => routing.apply(mix.mix)}
          onCancel={routing.cancelPlan}
        />
      )}
    </MonitorMixRow>
  )
}
