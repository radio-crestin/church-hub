import { Link } from '@tanstack/react-router'
import {
  ChevronRight,
  Lock,
  MonitorSmartphone,
  SquareTerminal,
} from 'lucide-react'
import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { useOnPageReturn } from '~/hooks/useOnPageReturn'
import { usePermissions } from '~/provider/permissions-provider'
import { ConfirmModal } from '~/ui/modal'
import { EmptyState } from '~/ui/page'
import { NewTerminalButtons } from './NewTerminalButtons'
import { NewTerminalNotice } from './NewTerminalNotice'
import { OtherDevicesRow } from './OtherDevicesRow'
import { SessionModeSwitch } from './SessionModeSwitch'
import { TerminalPane } from './TerminalPane'
import { TERMINAL_PANEL_ID, terminalTabId } from './TerminalTab'
import { TerminalTabs } from './TerminalTabs'
import { TerminalTools } from './TerminalTools'
import { ControlBarPortal } from '../../components/workspace/ControlBarPortal'
import { MixingRequestError } from '../../service/MixingRequestError'
import { TERMINAL_VIEW_PERMISSIONS } from '../constants'
import { UnsentMessagesContext } from '../context/UnsentMessagesContext'
import { ConversationPane } from '../conversation/components/ConversationPane'
import { useNewTerminal } from '../hooks/useNewTerminal'
import { useSelectedTerminal } from '../hooks/useSelectedTerminal'
import { useTabShortcuts } from '../hooks/useTabShortcuts'
import { useTerminalActions } from '../hooks/useTerminalActions'
import { useTerminals } from '../hooks/useTerminals'
import { OPEN_TERMINAL_EVENT, openTerminal } from '../openTerminal'
import type { TerminalInfo } from '../types'

/**
 * Mixing's Agents view: Claude Code, Codex or a shell running on this
 * computer, already connected to Mixing. Sessions keep running when this
 * closes and come back when it opens, here or on another screen. Each is a
 * tab in the control bar, where + starts another at once (CH-379). The
 * workspace's right pane sits beside it (Changes, CH-280). Agents outside the app connect in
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
  const selected = useSelectedTerminal()
  const unsent = useContext(UnsentMessagesContext)
  useEffect(() => {
    if (list.data) unsent.keepOnly(list.data.terminals.map(({ id }) => id))
  }, [list.data, unsent])
  const [closing, setClosing] = useState<TerminalInfo | null>(null)
  const [searching, setSearching] = useState(false)
  // The terminal opened on this screen: it takes the size and the keyboard.
  const [takesOver, setTakesOver] = useState<string | null>(null)
  // On a page left and come back to, it only shows: another screen may have it.
  useOnPageReturn(() => setTakesOver(null))
  const touch = useMediaQuery('(pointer: coarse)')
  const current =
    terminals.find((terminal) => terminal.id === selected) ?? terminals.at(-1)

  const select = (id: string, takeOver: boolean) => {
    openTerminal(id)
    setSearching(false)
    setTakesOver(takeOver ? id : null)
  }
  // On a phone, a press on a tab opens no keyboard over the terminal.
  const open = (id: string) => select(id, !touch)

  const create = useNewTerminal(canRun, (terminal) => select(terminal.id, true))

  // Another session shows, chosen here or elsewhere (also while this page was
  // hidden): the search was for the one before.
  useEffectOnChange(() => setSearching(false), [selected])

  // A playbook's Guide me or chat, or the notice of a question, only shows its session.
  useEffect(() => {
    const show = () => setTakesOver(null)
    window.addEventListener(OPEN_TERMINAL_EVENT, show)
    return () => window.removeEventListener(OPEN_TERMINAL_EVENT, show)
  }, [])

  // The tab beside the one closed takes its place.
  const closeNow = (id: string) => {
    if (id === current?.id) {
      const index = terminals.findIndex((terminal) => terminal.id === id)
      const beside = terminals[index + 1] ?? terminals[index - 1]
      if (beside) open(beside.id)
    }
    close.mutate(id)
  }

  // A running session's work would be lost: ask first. An ended one just goes.
  const askClose = (terminal: TerminalInfo) => {
    if (terminal.running) setClosing(terminal)
    else closeNow(terminal.id)
  }

  useTabShortcuts(canWatch && closing === null, (shortcut) => {
    if (shortcut === 'new') {
      if (canRun) void create.startNew()
      return
    }
    const index = terminals.findIndex((terminal) => terminal.id === current?.id)
    const step = shortcut === 'next' ? 1 : -1
    const target =
      terminals[(index + step + terminals.length) % terminals.length]
    if (target && target.id !== current?.id) open(target.id)
  })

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

  return (
    <>
      <ControlBarPortal place="tabs">
        <h2 className="shrink-0 px-1 text-sm font-semibold text-fg max-md:hidden">
          {t('sidebar:mixingViews.agents')}
        </h2>
        {terminals.length > 0 && (
          <TerminalTabs
            terminals={terminals}
            selected={current?.id ?? null}
            canRun={canRun}
            onSelect={(id, from) =>
              from === 'press' ? open(id) : select(id, false)
            }
            onClose={askClose}
          />
        )}
        {canRun && (
          <NewTerminalButtons
            onNew={(agent) => void create.startNew(agent)}
            starting={create.starting}
            isMissing={create.isMissing}
          />
        )}
        {current && (
          <TerminalTools
            terminal={current}
            onSearch={() => setSearching(true)}
          />
        )}
      </ControlBarPortal>
      {create.problem && (
        <NewTerminalNotice
          problem={create.problem}
          onDismiss={create.dismiss}
        />
      )}
      {terminals.length === 0 && list.isSuccess && (
        <EmptyState
          icon={SquareTerminal}
          title={t('terminals.empty')}
          hint={canRun ? t('terminals.emptyHint') : undefined}
          panel
          testId="mixing-terminals-empty"
        />
      )}
      {current && (
        <div
          id={TERMINAL_PANEL_ID}
          role="tabpanel"
          aria-labelledby={terminalTabId(current.id)}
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
              takeOver={current.id === takesOver}
              onRestart={() => restart.mutate(current.id)}
              onClose={() => closeNow(current.id)}
              onOpenChanges={onOpenChanges}
            />
          ) : (
            <TerminalPane
              key={`${current.id}-terminal`}
              terminal={current}
              canRun={canRun}
              onRestart={() => restart.mutate(current.id)}
              onClose={() => closeNow(current.id)}
              searching={searching}
              onSearching={setSearching}
              takeOver={current.id === takesOver}
            />
          )}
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
          if (closing) closeNow(closing.id)
          setClosing(null)
        }}
        onCancel={() => setClosing(null)}
      />
    </>
  )
}
