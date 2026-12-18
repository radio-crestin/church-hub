import { useTranslation } from 'react-i18next'

import type { PlanText } from '../../types'
import { planText } from '../../utils/planText'
import type { DiskSpace, RecordingCard } from '../types'
import { formatBytes } from '../utils/formatBytes'
import { lastsText } from '../utils/lastsText'
import { recordingSecondsLeft } from '../utils/recordingSecondsLeft'

interface RecordPanelFactsProps {
  /** The card the recording comes from; null: none found (`problem` says why); undefined: not known yet. */
  card: RecordingCard | null | undefined
  problem: PlanText | undefined
  disk: DiskSpace | undefined
  tracks: number
}

/** The sound card a recording comes from, and how long the free space lasts at that many tracks. */
export function RecordPanelFacts({
  card,
  problem,
  disk,
  tracks,
}: RecordPanelFactsProps) {
  const { t, i18n } = useTranslation('mixing')
  const seconds = disk
    ? recordingSecondsLeft(
        disk.freeBytes,
        tracks,
        card?.sampleRate ?? undefined,
      )
    : 0
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-fg-hint">{t('recordings.recordPanel.soundCard')}</dt>
      <dd className="text-fg-body" data-testid="mixing-recordings-record-card">
        {card
          ? card.name
          : problem
            ? planText(problem, t)
            : t('recordings.recordPanel.consoleUsb')}
        {card?.why && (
          <span className="block text-fg-hint">{planText(card.why, t)}</span>
        )}
      </dd>
      {disk && (
        <>
          <dt className="text-fg-hint">{t('recordings.recordPanel.disk')}</dt>
          <dd className="text-fg-body tabular-nums">
            {t('recordings.disk.free', {
              size: formatBytes(disk.freeBytes, i18n.language),
            })}
            {' · '}
            {lastsText(t, seconds, tracks)}
          </dd>
        </>
      )}
    </dl>
  )
}
