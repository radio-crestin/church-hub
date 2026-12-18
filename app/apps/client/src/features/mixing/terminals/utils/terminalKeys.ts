import type { Terminal } from '@xterm/xterm'

import { isMac } from './isMac'

export interface TerminalKeyActions {
  send: (data: string) => void
  openSearch: () => void
  zoom: (delta: number) => void
}

/**
 * The terminal's own shortcuts (AI Mixing's handleKey): Shift+Enter is a new
 * line for agents, Cmd/Ctrl+C copies a selection (else it interrupts),
 * Cmd+F (Ctrl+Shift+F off a Mac) searches, Cmd/Ctrl +, − and 0 size the
 * text. Returns false for a key it handled, so xterm doesn't send it.
 */
export function terminalKeys(term: Terminal, actions: TerminalKeyActions) {
  const mac = isMac()
  return (event: KeyboardEvent): boolean => {
    if (event.type !== 'keydown') return true
    const mod = mac ? event.metaKey : event.ctrlKey
    const key = event.key.toLowerCase()
    if (event.key === 'Enter' && event.shiftKey && !mod) {
      event.preventDefault()
      actions.send('\x1b\r')
      return false
    }
    if (mod && key === 'c' && (term.hasSelection() || event.shiftKey)) {
      void navigator.clipboard?.writeText(term.getSelection())
      if (!mac) term.clearSelection()
      return false
    }
    // Ctrl+V off a Mac: the browser's paste, not ^V.
    if (mod && key === 'v') return false
    if (mod && key === 'f' && (mac || event.shiftKey)) {
      event.preventDefault()
      actions.openSearch()
      return false
    }
    if (mod && (key === '=' || key === '+' || key === '-' || key === '0')) {
      event.preventDefault()
      actions.zoom(key === '0' ? 0 : key === '-' ? -1 : 1)
      return false
    }
    return true
  }
}
