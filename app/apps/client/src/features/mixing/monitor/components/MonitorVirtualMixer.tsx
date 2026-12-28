import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { MonitorMixRow } from './MonitorMixRow'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import type { MonitorVirtual } from '../types'

const WHOLE = 'broadcast'

interface MonitorVirtualMixerProps {
  mixer: MonitorVirtual
  /** What this device hears now, by its key. */
  listening: string | null
  listenersOf: (mixKey: string) => number
  onToggle: (mixKey: string) => void
  /** They run the mixer, so may hear one microphone alone, off the air too. */
  canControl: boolean
}

/** Church Hub's virtual mixer in Monitor audio: the whole mix first, then its groups and effects, then its inputs. */
export function MonitorVirtualMixer({
  mixer,
  listening,
  listenersOf,
  onToggle,
  canControl,
}: MonitorVirtualMixerProps) {
  const { t } = useTranslation('mixing')
  const name = mixerName({ ...mixer, kind: 'virtual' }, t)
  const row = (mixKey: string, label: string, hint: string) => (
    <MonitorMixRow
      key={mixKey}
      mixKey={mixKey}
      label={label}
      hint={hint}
      playable={mixer.running}
      active={listening === mixKey}
      listeners={listenersOf(mixKey)}
      onListen={() => onToggle(mixKey)}
    />
  )
  return (
    <section
      aria-label={name}
      className="rounded-xl border border-line bg-panel px-3"
      data-testid="monitor-virtual"
    >
      <ul className="divide-y divide-line">
        {row(WHOLE, name, t('monitor.virtual.whole'))}
        {mixer.running &&
          mixer.parts
            .filter(({ kind }) => canControl || kind !== 'channel')
            .map((part) =>
              row(part.mixKey, part.name, t(`monitor.virtual.${part.kind}`)),
            )}
      </ul>
      {!mixer.running && (
        <p className="border-t border-line py-3 text-sm text-fg-body">
          {t('monitor.virtual.off')}{' '}
          <Link
            to="/mixing"
            search={{ mixer: mixer.id }}
            className="font-medium text-fg underline"
            data-testid="monitor-virtual-open"
          >
            {t('monitor.virtual.open')}
          </Link>
        </p>
      )}
    </section>
  )
}
