import { useTranslation } from 'react-i18next'

import { MonitorConsoleMix } from './MonitorConsoleMix'
import { MonitorMixRow } from './MonitorMixRow'
import { MonitorVirtualMixer } from './MonitorVirtualMixer'
import { planText } from '../../utils/planText'
import type { useMonitorRouting } from '../hooks/useMonitorRouting'
import type { MonitorMix, MonitorStatus } from '../types'

interface MonitorMixListProps {
  data: MonitorStatus
  /** The console's mixes; none while no console answers. */
  mixes: MonitorMix[] | undefined
  /** What this device hears now, by its key. */
  listening: string | null
  onToggle: (mixKey: string) => void
  routing: ReturnType<typeof useMonitorRouting>
  canControl: boolean
}

/** What can be heard: the hall first, then the stream, the monitors, and last what the mixer's own headphones hear. */
export function MonitorMixList({
  data,
  mixes = [],
  listening,
  onToggle,
  routing,
  canControl,
}: MonitorMixListProps) {
  const { t } = useTranslation('mixing')
  const listenersOf = (mixKey: string) =>
    data.streams.find((s) => s.mixKey === mixKey)?.listeners ?? 0
  const consoleMix = (mix: MonitorMix) => (
    <MonitorConsoleMix
      key={mix.mixKey}
      mix={mix}
      isLost={data.routings.some(
        (r) => r.mixKey === mix.mixKey && r.state === 'lost',
      )}
      isHeard={listening === mix.mixKey}
      listeners={listenersOf(mix.mixKey)}
      onToggle={() => onToggle(mix.mixKey)}
      routing={routing}
      canControl={canControl}
    />
  )
  return (
    <ul
      aria-label={t('monitor.mixes')}
      className="divide-y divide-line border-t border-line"
    >
      {mixes.filter(({ mix }) => mix.kind === 'main').map(consoleMix)}
      {data.virtual && (
        <MonitorVirtualMixer
          mixer={data.virtual}
          listening={listening}
          listenersOf={listenersOf}
          onToggle={onToggle}
          canControl={canControl}
        />
      )}
      {mixes.filter(({ mix }) => mix.kind === 'bus').map(consoleMix)}
      {mixes.length > 0 && data.solo && (
        <MonitorMixRow
          mixKey="solo"
          label={t('monitor.soloRow')}
          hint={
            data.solo.problem
              ? planText(data.solo.problem, t)
              : t('monitor.soloHint')
          }
          playable={!data.solo.problem}
          active={listening === 'solo'}
          listeners={listenersOf('solo')}
          onListen={() => onToggle('solo')}
        />
      )}
    </ul>
  )
}
