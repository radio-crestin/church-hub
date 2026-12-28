import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { MonitorMixRow } from './MonitorMixRow'
import { useStreamSource } from '../../mixers/hooks/useStreamSource'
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

/** Church Hub's virtual mixer in Listen: the stream, once OBS plays it, else by its name; under it, folded away, one part of it alone. */
export function MonitorVirtualMixer({
  mixer,
  listening,
  listenersOf,
  onToggle,
  canControl,
}: MonitorVirtualMixerProps) {
  const { t } = useTranslation('mixing')
  const stream = useStreamSource()
  const isStream = stream !== 'console' && stream?.mixerId === mixer.id
  const name = mixerName({ ...mixer, kind: 'virtual' }, t)
  const row = (
    mixKey: string,
    label: string,
    hint: string,
    action?: ReactNode,
  ) => (
    <MonitorMixRow
      key={mixKey}
      mixKey={mixKey}
      label={label}
      hint={hint}
      playable={mixer.running}
      active={listening === mixKey}
      listeners={listenersOf(mixKey)}
      onListen={() => onToggle(mixKey)}
      actions={action}
    />
  )
  const parts = mixer.running
    ? mixer.parts.filter(({ kind }) => canControl || kind !== 'channel')
    : []
  return (
    <>
      {row(
        WHOLE,
        isStream ? t('monitor.stream') : name,
        !mixer.running
          ? t('monitor.virtual.off')
          : isStream
            ? `${t('monitor.streamHint')} · ${name}`
            : t('monitor.virtual.notOnStream'),
        !mixer.running && (
          <Link
            to="/mixing"
            search={{ mixer: mixer.id }}
            className="flex h-11 shrink-0 items-center rounded-lg bg-field px-3 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
            data-testid="monitor-virtual-open"
          >
            {t('monitor.virtual.open')}
          </Link>
        ),
      )}
      {parts.length > 0 && (
        <li>
          <details
            className="group"
            open={parts.some(({ mixKey }) => mixKey === listening) || undefined}
          >
            <summary
              data-testid="monitor-virtual-parts"
              className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg text-sm font-medium text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus [&::-webkit-details-marker]:hidden"
            >
              <ChevronRight
                aria-hidden="true"
                strokeWidth={1.5}
                className="h-4 w-4 transition-transform group-open:rotate-90"
              />
              {isStream
                ? t('monitor.streamParts')
                : t('monitor.virtual.partsOf', { name })}
            </summary>
            <ul className="divide-y divide-line pl-5">
              {parts.map((part) =>
                row(part.mixKey, part.name, t(`monitor.virtual.${part.kind}`)),
              )}
            </ul>
          </details>
        </li>
      )}
    </>
  )
}
