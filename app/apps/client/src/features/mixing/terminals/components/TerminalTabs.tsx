import { type KeyboardEvent, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { revealInRow } from '~/ui/scroll/revealInRow'
import { TerminalTab, terminalTabId } from './TerminalTab'
import type { TerminalInfo } from '../types'

interface TerminalTabsProps {
  terminals: TerminalInfo[]
  selected: string | null
  canRun: boolean
  /** From a press, the terminal takes the keyboard; from the arrow keys, the tabs keep it. */
  onSelect: (id: string, from: 'press' | 'arrows') => void
  onClose: (terminal: TerminalInfo) => void
}

/** The terminals as tabs: ← → Home and End move between them, Delete closes one. More than fit scroll sideways. */
export function TerminalTabs({
  terminals,
  selected,
  canRun,
  onSelect,
  onClose,
}: TerminalTabsProps) {
  const { t } = useTranslation('mixing')
  const strip = useRef<HTMLDivElement>(null)

  // With more tabs than fit, the one shown is in view, whatever room the bar leaves them.
  useEffect(() => {
    const row = strip.current
    if (!row || !selected) return
    const observer = new ResizeObserver(() => {
      const tab = document.getElementById(terminalTabId(selected))
      if (tab?.parentElement) revealInRow(row, tab.parentElement)
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [selected])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const index = terminals.findIndex((terminal) => terminal.id === selected)
    const count = terminals.length
    const target = {
      ArrowLeft: (index - 1 + count) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key]
    const closes = event.key === 'Delete' && canRun
    if (target === undefined && !closes) return
    event.preventDefault()
    // The arrows also move the mixer's strip selection (useWorkspaceShortcuts).
    event.stopPropagation()
    if (target === undefined) {
      onClose(terminals[index])
      return
    }
    const next = terminals[target].id
    onSelect(next, 'arrows')
    document.getElementById(terminalTabId(next))?.focus()
  }

  // `relative`: the tabs' screen-reader texts are absolute, and would widen the page.
  return (
    <div
      ref={strip}
      role="tablist"
      aria-label={t('terminals.sessions')}
      data-testid="mixing-terminal-sessions"
      onKeyDown={onKeyDown}
      onWheel={(event) => {
        // A mouse's wheel has only up and down.
        if (!event.deltaX) event.currentTarget.scrollLeft += event.deltaY
      }}
      className="relative flex min-w-0 items-center gap-1 overflow-x-auto scrollbar-none"
    >
      {terminals.map((terminal) => (
        <TerminalTab
          key={terminal.id}
          terminal={terminal}
          active={terminal.id === selected}
          canRun={canRun}
          onSelect={() => onSelect(terminal.id, 'press')}
          onClose={() => onClose(terminal)}
        />
      ))}
    </div>
  )
}
