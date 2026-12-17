import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { ConfirmModal } from '~/ui/modal'
import { NewTerminalCard } from './NewTerminalCard'
import { TerminalPane } from './TerminalPane'
import { TerminalStatusBar } from './TerminalStatusBar'
import { ConnectAgentCard } from '../../agents/components/connect/ConnectAgentCard'
import { MixingNotice } from '../../components/MixingNotice'
import { SELECTED_TERMINAL_KEY } from '../constants'
import { useTerminalActions } from '../hooks/useTerminalActions'
import { useTerminals } from '../hooks/useTerminals'
import type { TerminalInfo } from '../types'

/**
 * Setup › Terminals: Claude Code, Codex or a shell running on this
 * computer, already connected to Mixing. Sessions keep running when this
 * closes and come back when it opens, here or on another screen; the list
 * of sessions sits under the terminal. Agents outside the app connect with
 * the card below.
 */
export function TerminalsSection() {
  const { t } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  const canWatch =
    hasPermission('mixing.terminals_watch') ||
    hasPermission('mixing.terminals_run')
  const list = useTerminals(canWatch)
  const { restart, close } = useTerminalActions()
  const terminals = list.data?.terminals ?? []
  const canRun = list.data?.canRun ?? false
  const [selected, setSelected] = useState<string | null>(() =>
    localStorage.getItem(SELECTED_TERMINAL_KEY),
  )
  const [adding, setAdding] = useState(false)
  const [closing, setClosing] = useState<TerminalInfo | null>(null)
  const current =
    terminals.find((terminal) => terminal.id === selected) ?? terminals.at(-1)

  const select = (id: string) => {
    localStorage.setItem(SELECTED_TERMINAL_KEY, id)
    setSelected(id)
  }

  useEffect(() => {
    if (terminals.length === 0) setAdding(false)
  }, [terminals.length])

  // A running session's work would be lost: ask first. An ended one just goes.
  const askClose = (terminal: TerminalInfo) => {
    if (terminal.running) setClosing(terminal)
    else close.mutate(terminal.id)
  }

  if (!canWatch) {
    return (
      <MixingNotice testId="mixing-terminals-locked">
        {t('terminals.locked')}
      </MixingNotice>
    )
  }

  const showForm = canRun && (adding || terminals.length === 0)
  return (
    <>
      {showForm && (
        <NewTerminalCard
          onStarted={(terminal) => {
            select(terminal.id)
            setAdding(false)
          }}
          onCancel={terminals.length > 0 ? () => setAdding(false) : undefined}
        />
      )}
      {terminals.length === 0 && !canRun && list.isSuccess && (
        <p
          className="text-sm text-fg-hint"
          data-testid="mixing-terminals-empty"
        >
          {t('terminals.empty')}
        </p>
      )}
      {current && (
        <div className="flex h-[min(640px,70dvh)] shrink-0 flex-col gap-2">
          <TerminalPane
            key={current.id}
            terminal={current}
            canRun={canRun}
            onRestart={() => restart.mutate(current.id)}
            onClose={() => close.mutate(current.id)}
          />
          <TerminalStatusBar
            terminals={terminals}
            selected={current.id}
            onSelect={select}
            canRun={canRun}
            onClose={askClose}
            onNew={canRun && !showForm ? () => setAdding(true) : undefined}
          />
        </div>
      )}
      {hasPermission('mixing.setup') && <ConnectAgentCard canSetup />}
      <ConfirmModal
        isOpen={closing !== null}
        title={t('terminals.confirmClose.title', { label: closing?.label })}
        message={t('terminals.confirmClose.message')}
        confirmLabel={t('terminals.close')}
        variant="danger"
        testId="mixing-terminal-confirm-close"
        onConfirm={() => {
          if (closing) close.mutate(closing.id)
          setClosing(null)
        }}
        onCancel={() => setClosing(null)}
      />
    </>
  )
}
