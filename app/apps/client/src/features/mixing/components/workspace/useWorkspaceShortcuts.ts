import { useCallback } from 'react'

import {
  KEYBOARD_PRIORITY,
  useKeyboardNavigationHandler,
} from '~/features/keyboard-shortcuts'
import { isTypingTarget } from '~/utils/isTypingTarget'
import { PANE_KEYS } from './paneKeys'
import type { MixingPane, MixingView } from '../../types'
import { MIXING_VIEWS } from '../../utils/isMixingView'

interface WorkspaceShortcuts {
  view: MixingView
  onView: (view: MixingView) => void
  onTogglePane: (pane: MixingPane) => void
  /** Undefined when this user may not change the sound: the keys are left alone. */
  onUndo?: () => void
  onRedo?: () => void
  /** Moves the selection one strip left (-1) or right (1). */
  onMoveSelection: (step: number) => void
}

/** Whether nothing that takes keys has focus: the page itself, or a strip's name. */
function isResting(target: EventTarget | null): boolean {
  return (
    target === document.body ||
    (target instanceof HTMLElement && target.dataset.stripSelect !== undefined)
  )
}

/**
 * The workspace's keys on a computer: 1-5 open a view, Tab swaps Service and
 * Mixer while nothing has focus, Ctrl/Cmd+Alt+B/D/C/A/R show the panes,
 * Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z undo and redo, ← → move the selection.
 * Keys typed into a field are left alone. Registered above the app's slide
 * keys, so ← → move the selection here instead of the projector's slide.
 */
export function useWorkspaceShortcuts({
  view,
  onView,
  onTogglePane,
  onUndo,
  onRedo,
  onMoveSelection,
}: WorkspaceShortcuts) {
  const onKeyDown = useCallback(
    (event: KeyboardEvent): boolean => {
      if (event.defaultPrevented || isTypingTarget(event.target as Element)) {
        return false
      }
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (mod && event.altKey) {
        const pane = (Object.keys(PANE_KEYS) as MixingPane[]).find(
          (candidate) =>
            event.code === `Key${PANE_KEYS[candidate].toUpperCase()}`,
        )
        if (!pane) return false
        event.preventDefault()
        onTogglePane(pane)
        return true
      }
      if (mod && (key === 'z' || key === 'y')) {
        const run = key === 'y' || event.shiftKey ? onRedo : onUndo
        if (!run) return false
        event.preventDefault()
        run()
        return true
      }
      if (mod || event.altKey) return false
      const number = Number(event.key)
      const target = MIXING_VIEWS[number - 1]
      if (Number.isInteger(number) && target && !event.shiftKey) {
        event.preventDefault()
        onView(target)
        return true
      }
      if (!isResting(event.target)) return false
      if (event.key === 'Tab' && event.target === document.body) {
        if (view !== 'service' && view !== 'mixer') return false
        event.preventDefault()
        onView(view === 'service' ? 'mixer' : 'service')
        return true
      }
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (!step) return false
      event.preventDefault()
      onMoveSelection(step)
      return true
    },
    [view, onView, onTogglePane, onUndo, onRedo, onMoveSelection],
  )
  useKeyboardNavigationHandler(
    'mixing-workspace',
    KEYBOARD_PRIORITY.PAGE,
    onKeyDown,
  )
}
