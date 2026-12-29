import { Redo2, Undo2 } from 'lucide-react'

import { BarIconButton } from './BarIconButton'
import { useUndoRedoActions } from '../../hooks/useUndoRedoActions'

/** Undo and Redo as icons, in the control bar: at hand whichever panels are open. */
export function HistoryButtons() {
  const { undo, redo } = useUndoRedoActions()
  return (
    <>
      <BarIconButton
        label={undo.label}
        disabled={undo.disabled}
        onClick={undo.run}
        testId="mixing-undo"
      >
        <Undo2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      </BarIconButton>
      <BarIconButton
        label={redo.label}
        disabled={redo.disabled}
        onClick={redo.run}
        testId="mixing-redo"
      >
        <Redo2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      </BarIconButton>
    </>
  )
}
