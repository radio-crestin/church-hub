import { useTranslation } from 'react-i18next'

import type { DiskSpace } from '../types'
import { formatBytes } from '../utils/formatBytes'
import { lastsText } from '../utils/lastsText'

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
  return (
    <span
      data-testid="mixing-recordings-disk"
      className="text-sm text-fg-hint tabular-nums"
    >
      {tracks && disk.secondsLeft !== undefined
        ? `${free} · ${lastsText(t, disk.secondsLeft, tracks)}`
        : free}
    </span>
  )
}
