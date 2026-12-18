import { useTranslation } from 'react-i18next'

import type { DiskSpace } from '../types'
import { formatBytes } from '../utils/formatBytes'

interface DiskSpaceTextProps {
  disk: DiskSpace
  /** While recording: how many tracks the time left is for. */
  tracks?: number
}

/** "312 GB free", and while recording "· about 41 h at 32 tracks". */
export function DiskSpaceText({ disk, tracks }: DiskSpaceTextProps) {
  const { t, i18n } = useTranslation('mixing')
  const free = t('recordings.disk.free', {
    size: formatBytes(disk.freeBytes, i18n.language),
  })
  const hours =
    tracks && disk.secondsLeft !== undefined
      ? Math.floor(disk.secondsLeft / 3600)
      : null
  return (
    <span
      data-testid="mixing-recordings-disk"
      className="text-sm text-fg-hint tabular-nums"
    >
      {hours === null
        ? free
        : `${free} · ${t('recordings.disk.lasts', { hours, count: tracks })}`}
    </span>
  )
}
