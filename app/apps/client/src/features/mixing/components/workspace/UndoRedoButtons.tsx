import { Redo2, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatShortcutForDisplay } from '~/features/keyboard-shortcuts'
import { BarIconButton } from './BarIconButton'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { useUndoRedo } from '../../hooks/useUndoRedo'
import type { MixChange } from '../../types'
import { writtenBackText } from '../../utils/writtenBackText'

interface UndoRedoButtonsProps {
  history: ReturnType<typeof useUndoRedo>
}

/** Undo and Redo on the shared change log; their tooltips name what they take back. */
export function UndoRedoButtons({ history }: UndoRedoButtonsProps) {
  const { t } = useTranslation('mixing')
  const { mix, canControl } = useMixingConsole()
  const what = (change: MixChange | null) =>
    change ? writtenBackText(change, mix, t) : ''
  const shortcut = (keys: string) => formatShortcutForDisplay(keys)

  return (
    <div className="flex shrink-0 items-center gap-0.5 max-md:-order-1 max-md:ml-auto">
      <BarIconButton
        label={
          history.undo
            ? t('bar.undo', {
                what: what(history.undo),
                key: shortcut('CommandOrControl+Z'),
              })
            : t('bar.nothingToUndo')
        }
        disabled={!canControl || !history.undo || history.isPending}
        onClick={history.runUndo}
        testId="mixing-undo"
      >
        <Undo2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      </BarIconButton>
      <BarIconButton
        label={
          history.redo
            ? t('bar.redo', {
                what: what(history.redo),
                key: shortcut('CommandOrControl+Shift+Z'),
              })
            : t('bar.nothingToRedo')
        }
        disabled={!canControl || !history.redo || history.isPending}
        onClick={history.runRedo}
        testId="mixing-redo"
      >
        <Redo2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      </BarIconButton>
    </div>
  )
}
