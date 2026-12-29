import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { useOnPageReturn } from '~/hooks/useOnPageReturn'
import { ConfirmModal } from '~/ui/modal'
import { NewTerminalDialog } from './NewTerminalDialog'
import { NewTerminalNotice } from './NewTerminalNotice'
import { NoTerminals } from './NoTerminals'
import { SessionModeError } from './SessionModeError'
import { TerminalPane } from './TerminalPane'
import { TerminalsRow } from './TerminalsRow'
import { TERMINAL_PANEL_ID, terminalTabId } from './TerminalTab'
import { useShownAgent } from '../../hooks/useShownAgent'
import { UnsentMessagesContext } from '../context/UnsentMessagesContext'
import { ConversationPane } from '../conversation/components/ConversationPane'
import { useNewTerminal } from '../hooks/useNewTerminal'
import { useOpenFirst } from '../hooks/useOpenFirst'
import { useSelectedTerminal } from '../hooks/useSelectedTerminal'
import { useShowAgentOf } from '../hooks/useShowAgentOf'
import { useStartableAgents } from '../hooks/useStartableAgents'
import { useTabShortcuts } from '../hooks/useTabShortcuts'
import { useTerminalActions } from '../hooks/useTerminalActions'
import { usePutOnScreen } from '../hooks/useTerminalOnScreen'
import { useTerminals } from '../hooks/useTerminals'
import { OPEN_TERMINAL_EVENT, selectTerminal } from '../openTerminal'
import type { TerminalAgent, TerminalInfo } from '../types'

/**
 * Claude Code, Codex or a shell running on this computer, already connected
 * to Mixing, for who may see them. Sessions keep running when this closes and
 * come back when it opens, here or on another screen; when none runs, one
 * opens by itself (useOpenFirst). Each is a tab in the row right above it,
 * where + asks which kind to start (CH-413). The same conversation shows large
 * on Agents and beside the faders.
 */
export function TerminalsWorkspace({
  isInPane,
  onOpenChanges,
}: {
  /** Beside the faders, in a pane that frames it already. */
  isInPane: boolean
  /** Opens what the agent changed on the mixer (the Changes pane). */
  onOpenChanges: () => void
}) {
  const { t } = useTranslation('mixing')
  const { setScope } = useShownAgent()
  const list = useTerminals(true)
  const { restart, close, switchMode } = useTerminalActions()
  const terminals = list.data?.terminals ?? []
  const canRun = list.data?.canRun ?? false
  const selected = useSelectedTerminal()
  const unsent = useContext(UnsentMessagesContext)
  useEffect(() => {
    if (list.data) unsent.keepOnly(list.data.terminals.map(({ id }) => id))
  }, [list.data, unsent])
  const [closing, setClosing] = useState<TerminalInfo | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [searching, setSearching] = useState(false)
  // The terminal opened on this screen: it takes the size and the keyboard.
  const [takesOver, setTakesOver] = useState<string | null>(null)
  // On a page left and come back to, it only shows: another screen may have it.
  useOnPageReturn(() => setTakesOver(null))
  const touch = useMediaQuery('(pointer: coarse)')
  const current =
    terminals.find((terminal) => terminal.id === selected) ?? terminals.at(-1)

  const select = (id: string, takeOver: boolean) => {
    selectTerminal(id)
    setSearching(false)
    setTakesOver(takeOver ? id : null)
  }
  // On a phone, a press on a tab opens no keyboard over the terminal.
  const open = (id: string) => select(id, !touch)

  const create = useNewTerminal()
  const start = async (
    agent: TerminalAgent,
    takeOver: boolean,
    onlyIfNone = false,
  ) => {
    const terminal = await create.startNew(agent, { onlyIfNone })
    if (terminal) select(terminal.id, takeOver)
  }
  // Nobody asked for the one that opens by itself: on a phone, no keyboard
  // either. Another screen may have opened one since: then that one shows.
  const opening = useOpenFirst(
    (agent) => void start(agent, !touch, true),
    isInPane,
  )
  const { checked, preferred } = useStartableAgents()
  useShowAgentOf(current)
  usePutOnScreen(current?.id)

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

  useTabShortcuts(closing === null && !choosing, (shortcut) => {
    if (shortcut === 'new') {
      if (canRun) setChoosing(true)
      return
    }
    const index = terminals.findIndex((terminal) => terminal.id === current?.id)
    const step = shortcut === 'next' ? 1 : -1
    const target =
      terminals[(index + step + terminals.length) % terminals.length]
    if (target && target.id !== current?.id) open(target.id)
  })

  const modeError =
    switchMode.isError && switchMode.variables?.id === current?.id
      ? (switchMode.error as Error)
      : null
  return (
    <>
      {create.problem && (
        <NewTerminalNotice
          problem={create.problem}
          onDismiss={create.dismiss}
        />
      )}
      <div
        data-testid="mixing-terminals-window"
        // On its own page its content adds no height: on a phone the page would grow with the chat, and its end leave the screen.
        className={`flex flex-1 flex-col overflow-hidden bg-panel ${
          isInPane
            ? 'min-h-0'
            : 'min-h-88 rounded-xl border border-line [contain:size] lg:min-h-0'
        }`}
      >
        {(current || canRun) && (
          <TerminalsRow
            terminals={terminals}
            current={current}
            canRun={canRun}
            starting={create.starting}
            onSelect={(id, from) =>
              from === 'press' ? open(id) : select(id, false)
            }
            onClose={askClose}
            onNew={() => setChoosing(true)}
            onSearch={() => setSearching(true)}
            switchMode={switchMode}
          />
        )}
        {modeError && <SessionModeError error={modeError} />}
        {!current && list.isSuccess && (
          <NoTerminals
            opening={opening}
            lacksAgent={isInPane && canRun && checked && !preferred}
            onNew={canRun ? () => setChoosing(true) : undefined}
          />
        )}
        {current && (
          <div
            id={TERMINAL_PANEL_ID}
            role="tabpanel"
            aria-labelledby={terminalTabId(current.id)}
            className="flex min-h-0 flex-1 flex-col"
          >
            {current.mode === 'conversation' ? (
              <ConversationPane
                key={`${current.id}-conversation`}
                terminal={current}
                canRun={canRun}
                takeOver={current.id === takesOver}
                onRestart={() => restart.mutate(current.id)}
                onClose={() => closeNow(current.id)}
                onOpenChanges={() => {
                  setScope('session')
                  onOpenChanges()
                }}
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
      </div>
      {choosing && (
        <NewTerminalDialog
          onChoose={(agent) => {
            setChoosing(false)
            void start(agent, true)
          }}
          onClose={() => setChoosing(false)}
        />
      )}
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
