import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FolderBrowser } from './FolderBrowser'
import { ImportPlanView, type ImportRequest } from './ImportPlanView'
import { RecordingsDialog } from './RecordingsDialog'
import { ToolError } from './ToolError'
import { useImportBrowse } from '../hooks/useImportBrowse'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { ImportPlan } from '../types'

interface ScanInput {
  path: string
  mediaFolders: string[]
  take?: string
}

/**
 * Import, in a modal: browse the computer for a session or a folder of stems, read it,
 * check the channel each track plays into, then import it. Its progress
 * shows in the list's row.
 */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mixing')
  const [folder, setFolder] = useState<string | undefined>()
  const [scanned, setScanned] = useState<ScanInput | null>(null)
  const browse = useImportBrowse(folder)
  const scan = useRecordingAction<ScanInput, ImportPlan>(
    'recording_import_scan',
  )
  const start = useRecordingAction<object>('recording_import')

  const read = (input: ScanInput) => {
    setScanned(input)
    scan.mutate(input)
  }
  const plan = scanned && scan.data && !scan.isPending ? scan.data : null

  return (
    <RecordingsDialog
      title={t('recordings.import.title')}
      onClose={onClose}
      testId="mixing-recordings-import-panel"
    >
      {scanned ? (
        <>
          <p className="truncate text-sm text-fg-hint">{scanned.path}</p>
          {scan.isPending && (
            <p className="text-sm text-fg-hint">
              {t('recordings.import.reading')}
            </p>
          )}
          <ToolError error={scan.error} />
          {plan && (
            <ImportPlanView
              plan={plan}
              busy={start.isPending}
              onTake={(take) => read({ ...scanned, take })}
              onAddFolder={(path) =>
                read({
                  ...scanned,
                  mediaFolders: [...scanned.mediaFolders, path],
                })
              }
              onBack={() => setScanned(null)}
              onImport={(request: ImportRequest) =>
                start.mutate({ ...scanned, ...request }, { onSuccess: onClose })
              }
            />
          )}
          <ToolError error={start.error} />
        </>
      ) : (
        <>
          <p className="text-sm text-fg-hint">{t('recordings.import.hint')}</p>
          <ToolError error={browse.error} />
          {browse.data && (
            <FolderBrowser
              result={browse.data}
              onOpen={setFolder}
              onPick={(path) => read({ path, mediaFolders: [] })}
            />
          )}
        </>
      )}
    </RecordingsDialog>
  )
}
