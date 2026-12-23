import { Link } from '@tanstack/react-router'
import {
  ChevronRight,
  Lock,
  MonitorSmartphone,
  SquareTerminal,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { ConfirmModal } from '~/ui/modal'
import { EmptyState } from '~/ui/page'
import { NewTerminalCard } from './NewTerminalCard'
import { OtherDevicesRow } from './OtherDevicesRow'
import { SessionModeSwitch } from './SessionModeSwitch'
import { TerminalPane } from './TerminalPane'
import { TerminalStatusBar } from './TerminalStatusBar'
import { MixingRequestError } from '../../service/MixingRequestError'
import { SELECTED_TERMINAL_KEY, TERMINAL_VIEW_PERMISSIONS } from '../constants'
import { ConversationPane } from '../conversation/components/ConversationPane'
import { useTerminalActions } from '../hooks/useTerminalActions'
import { useTerminals } from '../hooks/useTerminals'
import { OPEN_TERMINAL_EVENT } from '../openTerminal'
import type { TerminalInfo } from '../types'

/**
 * Mixing's Agents view: Claude Code, Codex or a shell running on this
 * computer, already connected to Mixing. Sessions keep running when this
 * closes and come back when it opens, here or on another screen; the list
 * of sessions runs along the terminal's edge. The workspace's right pane
 * sits beside it (Changes, CH-280). Agents outside the app connect in
 * Settings › Mixing › AI agents, linked below.
 */
export function TerminalsView({
  onOpenChanges,
}: {
  /** Opens what agents changed on the mixer (the pane on the right). */
  onOpenChanges: () => void
}) {
  const { t } = useTranslation('mixing')
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)
  const list = useTerminals(canWatch)
  const { restart, close } = useTerminalActions()
  const terminals = list.data?.terminals ?? []
  const canRun = list.data?.canRun ?? false
  const [selected, setSelected] = useState<string | null>(() =>
    localStorage.getItem(SELECTED_TERMINAL_KEY),
  )
  const [adding, setAdding] = useState(false)
  const [closing, setClosing] = useState<TerminalInfo | null>(null)
  const [searching, setSearching] = useState(false)
  const [startedHere, setStartedHere] = useState<string | null>(null)
  const current =
    terminals.find((terminal) => terminal.id === selected) ?? terminals.at(-1)

  const select = (id: string) => {
    localStorage.setItem(SELECTED_TERMINAL_KEY, id)
    setSelected(id)
    setSearching(false)
  }

  useEffect(() => {
    if (terminals.length === 0) setAdding(false)
  }, [terminals.length])

  // A playbook's Guide me or chat, or the notice of a question, shows its session.
  useEffect(() => {
    const show = (event: Event) => {
      const id = (event as CustomEvent<string>).detail
      setSelected(id)
      setSearching(false)
      setAdding(false)
    }
    window.addEventListener(OPEN_TERMINAL_EVENT, show)
    return () => window.removeEventListener(OPEN_TERMINAL_EVENT, show)
  }, [])

  // A running session's work would be lost: ask first. An ended one just goes.
  const askClose = (terminal: TerminalInfo) => {
    if (terminal.running) setClosing(terminal)
    else close.mutate(terminal.id)
  }

  if (!canWatch) {
    return (
      <EmptyState
        icon={Lock}
        title={t('terminals.locked')}
        panel
        testId="mixing-terminals-locked"
      />
    )
  }
  // Another device while "Terminals from other devices" is off.
  if (list.error instanceof MixingRequestError && list.error.status === 403) {
    return (
      <EmptyState
        icon={MonitorSmartphone}
        title={t('terminals.otherDevices.off')}
        panel
        testId="mixing-terminals-other-devices-off"
      />
    )
  }

  const showForm = canRun && (adding || terminals.length === 0)
  return (
    <>
      {showForm && (
        <div>
          <NewTerminalCard
            onStarted={(terminal) => {
              select(terminal.id)
              setStartedHere(terminal.id)
              setAdding(false)
            }}
            onCancel={terminals.length > 0 ? () => setAdding(false) : undefined}
          />
        </div>
      )}
      {terminals.length === 0 && !canRun && list.isSuccess && (
        <EmptyState
          icon={SquareTerminal}
          title={t('terminals.empty')}
          panel
          testId="mixing-terminals-empty"
        />
      )}
      {current && (
        <div
          data-testid="mixing-terminals-window"
          className="flex min-h-[min(640px,70dvh)] flex-1 flex-col overflow-hidden rounded-xl border border-line bg-panel lg:min-h-0"
        >
          {canRun && current.agent !== 'shell' && (
            <SessionModeSwitch key={current.id} terminal={current} />
          )}
          {current.mode === 'conversation' ? (
            <ConversationPane
              key={`${current.id}-conversation`}
              terminal={current}
              canRun={canRun}
              onRestart={() => restart.mutate(current.id)}
              onClose={() => close.mutate(current.id)}
              onOpenChanges={onOpenChanges}
            />
          ) : (
            <TerminalPane
              key={`${current.id}-terminal`}
              terminal={current}
              canRun={canRun}
              onRestart={() => restart.mutate(current.id)}
              onClose={() => close.mutate(current.id)}
              searching={searching}
              onSearching={setSearching}
              takeOver={current.id === startedHere}
            />
          )}
          {/* On a phone the sessions sit above the terminal, clear of the key bar and the app's tabs. */}
          <div className="max-md:order-first">
            <TerminalStatusBar
              terminals={terminals}
              selected={current.id}
              onSelect={select}
              canRun={canRun}
              onClose={askClose}
              onNew={canRun && !showForm ? () => setAdding(true) : undefined}
              onSearch={
                current.mode === 'terminal'
                  ? () => setSearching(true)
                  : undefined
              }
            />
          </div>
        </div>
      )}
      {list.data && (
        <OtherDevicesRow
          on={list.data.otherDevices}
          canChange={list.data.canChangeSettings}
        />
      )}
      <Link
        to="/settings/mixing/agents"
        data-testid="mixing-terminals-external"
        className="flex h-8 w-fit items-center gap-1.5 rounded-md text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
      >
        {t('terminals.external')}
        <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
      </Link>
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
