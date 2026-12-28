import { useTranslation } from 'react-i18next'

import { ChangeLog } from './ChangeLog'
import { ChangesTools } from './ChangesTools'
import { ComparePanel } from './ComparePanel'
import { useMixComparison } from '../../hooks/useMixComparison'
import { useMixLocators } from '../../hooks/useMixLocators'
import { useMixScenes } from '../../hooks/useMixScenes'
import { useMixSelection } from '../../hooks/useMixSelection'

/** The Changes pane: undo, redo, a snapshot and a marker over every change to the mixer as a short list with Undo, and the snapshots and markers to go back to. A snapshot compared from the browser shows above it. */
export function ChangesPane() {
  const { t } = useTranslation('mixing')
  const { select } = useMixSelection()
  const { comparison, compare } = useMixComparison()
  const { data: snapshots } = useMixScenes({ kind: 'snapshot' })
  const { data: markers } = useMixLocators()
  return (
    <div className="flex min-w-0 flex-col gap-3 px-3 py-1 [&>*]:shrink-0">
      <ChangesTools />
      {comparison && (
        <ComparePanel comparison={comparison} onClose={() => compare(null)} />
      )}
      <ChangeLog
        onSelectStrip={select}
        empty={t('changes.empty')}
        testId="mixing-changes"
        snapshots={snapshots}
        markers={markers}
      />
    </div>
  )
}
