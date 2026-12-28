import { useTranslation } from 'react-i18next'

import { BarButton } from './BarButton'
import { useUndoRedoActions } from '../../hooks/useUndoRedoActions'

/** Undo and Redo, in the control bar: at hand whichever panels are open. */
export function HistoryButtons() {
  const { t } = useTranslation('mixing')
  const { undo, redo } = useUndoRedoActions()
  return (
    <>
      <BarButton
        tooltip={undo.label}
        label={undo.label}
        disabled={undo.disabled}
        onClick={undo.run}
        testId="mixing-undo"
      >
        {t('changes.undo')}
      </BarButton>
      <BarButton
        tooltip={redo.label}
        label={redo.label}
        disabled={redo.disabled}
        onClick={redo.run}
        testId="mixing-redo"
      >
        {t('changes.redo')}
      </BarButton>
    </>
  )
}
