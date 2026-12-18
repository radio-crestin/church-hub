import { useTranslation } from 'react-i18next'

import type { DiskSpace } from '../types'
import { formatBytes } from '../utils/formatBytes'
import { recordingSecondsLeft } from '../utils/recordingSecondsLeft'

interface RecordPanelFactsProps {
  /** The sound card saved for the console; undefined: its USB interface. */
  soundCard: string | undefined
  disk: DiskSpace | undefined
  tracks: number
}

/** The sound card a recording comes from, and how long the free space lasts at that many tracks. */
export function RecordPanelFacts({
  soundCard,
  disk,
  tracks,
}: RecordPanelFactsProps) {
  const { t, i18n } = useTranslation('mixing')
  const hours = disk
    ? Math.floor(recordingSecondsLeft(disk.freeBytes, tracks) / 3600)
    : null
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-fg-hint">{t('recordings.recordPanel.soundCard')}</dt>
      <dd className="text-fg-body">
        {soundCard ?? t('recordings.recordPanel.consoleUsb')}
      </dd>
      {disk && (
        <>
          <dt className="text-fg-hint">{t('recordings.recordPanel.disk')}</dt>
          <dd className="text-fg-body tabular-nums">
            {t('recordings.disk.free', {
              size: formatBytes(disk.freeBytes, i18n.language),
            })}
            {' · '}
            {t('recordings.disk.lasts', { hours, count: tracks })}
          </dd>
        </>
      )}
    </dl>
  )
}
