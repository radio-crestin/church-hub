import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { useIsPhone } from '~/hooks/useIsPhone'
import { useMixingConsole } from './useMixingConsole'
import { useUndoRedo } from './useUndoRedo'
import type { MixChange } from '../types'
import { writtenBackText } from '../utils/writtenBackText'

/** Undo and Redo on the shared change log, each named by what it takes back and its keys. */
export function useUndoRedoActions() {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const history = useUndoRedo(true)
  // A phone has no keys to name.
  const isPhone = useIsPhone()
  const withKeys = (label: string, shortcut: string) =>
    isPhone ? label : `${label} (${formatShortcutForDisplay(shortcut)})`
  const labelled = (
    change: MixChange | null,
    key: 'undo' | 'redo',
    shortcut: string,
  ) => {
    // The list still ends with an older change: the button never names that one.
    if (history.isBehind && (key === 'undo' || change)) {
      return withKeys(t(`bar.${key}Last`), shortcut)
    }
    if (!change) {
      return t(key === 'undo' ? 'bar.nothingToUndo' : 'bar.nothingToRedo')
    }
    return withKeys(
      t(`bar.${key}`, { what: writtenBackText(change, mix, t) }),
      shortcut,
    )
  }

  return {
    undo: {
      label: labelled(history.undo, 'undo', 'CommandOrControl+Z'),
      disabled: !canControl || !history.canUndo,
      run: history.runUndo,
    },
    redo: {
      label: labelled(history.redo, 'redo', 'CommandOrControl+Shift+Z'),
      disabled: !canControl || !history.canRedo,
      run: history.runRedo,
    },
  }
}
