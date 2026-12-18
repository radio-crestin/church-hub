import { Circle, FolderInput, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button, HeaderIconButton } from '~/ui/button'
import { Tooltip } from '~/ui/tooltip'
import { DiskSpaceText } from './DiskSpaceText'
import type { DiskSpace } from '../types'

export type RecordingsPanelKind = 'record' | 'import' | 'settings'

interface RecordingsHeaderProps {
  disk: DiskSpace | undefined
  /** Tracks of the recording running now, for how long the disk lasts. */
  recordingTracks?: number
  /** Why Record can't start now; null: it can. */
  recordBlocked: string | null
  canImport: boolean
  open: RecordingsPanelKind | null
  onOpen: (panel: RecordingsPanelKind) => void
}

/** "Recordings", the free disk space, and Record, Import and the settings. */
export function RecordingsHeader({
  disk,
  recordingTracks,
  recordBlocked,
  canImport,
  open,
  onOpen,
}: RecordingsHeaderProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 className="text-lg font-semibold text-fg">
          {t('recordings.title')}
        </h2>
        {disk && <DiskSpaceText disk={disk} tracks={recordingTracks} />}
      </div>
      <div className="flex items-center gap-2">
        <Tooltip content={recordBlocked ?? ''} position="bottom">
          <Button
            size="sm"
            data-testid="mixing-recordings-record"
            aria-expanded={open === 'record'}
            disabled={recordBlocked !== null}
            onClick={() => onOpen('record')}
            className="max-md:h-11"
          >
            <Circle strokeWidth={2} className="h-3 w-3 fill-current" />
            {t('recordings.record')}
          </Button>
        </Tooltip>
        <Button
          size="sm"
          variant="secondary"
          data-testid="mixing-recordings-import"
          aria-expanded={open === 'import'}
          disabled={!canImport}
          onClick={() => onOpen('import')}
          className="aria-expanded:bg-selected max-md:h-11"
        >
          <FolderInput strokeWidth={1.75} className="h-3.5 w-3.5" />
          {t('recordings.import.open')}
        </Button>
        <HeaderIconButton
          label={t('recordings.settings.title')}
          data-testid="mixing-recordings-settings"
          pressed={open === 'settings'}
          onClick={() => onOpen('settings')}
        >
          <Settings strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
    </div>
  )
}
