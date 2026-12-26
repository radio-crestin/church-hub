import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { useMixingConsole } from './useMixingConsole'
import { useUndoRedo } from './useUndoRedo'
import type { MixChange } from '../types'
import { writtenBackText } from '../utils/writtenBackText'

/** Undo and Redo on the shared change log, each named by what it takes back and its keys. */
export function useUndoRedoActions() {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const history = useUndoRedo(true)
  const labelled = (
    change: MixChange | null,
    key: 'undo' | 'redo',
    shortcut: string,
  ) =>
    change
      ? t(`bar.${key}`, {
          what: writtenBackText(change, mix, t),
          key: formatShortcutForDisplay(shortcut),
        })
      : t(key === 'undo' ? 'bar.nothingToUndo' : 'bar.nothingToRedo')

  return {
    undo: {
      label: labelled(history.undo, 'undo', 'CommandOrControl+Z'),
      disabled: !canControl || !history.undo || history.isPending,
      run: history.runUndo,
    },
    redo: {
      label: labelled(history.redo, 'redo', 'CommandOrControl+Shift+Z'),
      disabled: !canControl || !history.redo || history.isPending,
      run: history.runRedo,
    },
  }
}
