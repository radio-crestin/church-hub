import {
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Composer } from './Composer'
import { ConversationItemView } from './ConversationItemView'
import { ConversationStarts } from './ConversationStarts'
import { TerminalExitBar } from '../../components/TerminalExitBar'
import { UnsentMessagesContext } from '../../context/UnsentMessagesContext'
import { useDroppedFiles } from '../../hooks/useDroppedFiles'
import { usePageVisible } from '../../hooks/usePageVisible'
import type { TerminalInfo } from '../../types'
import { useConversation } from '../useConversation'

interface ConversationPaneProps {
  terminal: TerminalInfo
  canRun: boolean
  /** Started or opened from this screen: its message box takes the keyboard. */
  takeOver: boolean
  onRestart: () => void
  onClose: () => void
  /** Opens what agents changed on the mixer. */
  onOpenChanges: () => void
}

/** Closer than this to the end, the list follows what comes in. */
const FOLLOW_PX = 80

/**
 * A session shown as a conversation: what was said, the agent's words,
 * its tools folded to a line each, its permission prompts and questions as
 * buttons, and the box to write in, files dropped or pasted on any of it.
 * It follows new items while it is scrolled to the end.
 */
export function ConversationPane({
  terminal,
  canRun,
  takeOver,
  onRestart,
  onClose,
  onOpenChanges,
}: ConversationPaneProps) {
  const { t } = useTranslation('mixing')
  const visible = usePageVisible()
  const { state, send } = useConversation(terminal.id, visible)
  const unsent = useContext(UnsentMessagesContext)
  const [files, setFiles] = useState(() => unsent.of(terminal.id).files)
  const list = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const canInput = state.canInput === true && state.running

  const attach = useCallback(
    (paths: string[]) => setFiles((current) => [...current, ...paths]),
    [],
  )
  const dropped = useDroppedFiles(terminal.id, canInput, attach)

  const say = (text: string, withFiles: string[]) => {
    if (!send({ t: 'say', text, files: withFiles })) return false
    following.current = true
    return true
  }

  useLayoutEffect(() => {
    const element = list.current
    if (element && following.current) element.scrollTop = element.scrollHeight
  }, [state.items])

  useEffectOnChange(() => {
    following.current = true
  }, [terminal.id])

  return (
    <div
      data-testid="mixing-conversation"
      data-terminal-id={terminal.id}
      data-connected={state.connected}
      data-busy={state.busy}
      data-can-input={canInput}
      className="@container relative flex min-h-0 flex-1 flex-col bg-panel"
      {...dropped.handlers}
      onPasteCapture={(event) => {
        const pasted = Array.from(event.clipboardData.files)
        if (pasted.length === 0 || !canInput) return
        event.preventDefault()
        dropped.give(pasted)
      }}
    >
      <div
        ref={list}
        role="log"
        aria-live="polite"
        aria-label={t('terminals.conversation.label', {
          agent: terminal.label,
        })}
        onScroll={(event) => {
          const element = event.currentTarget
          following.current =
            element.scrollHeight - element.scrollTop - element.clientHeight <
            FOLLOW_PX
        }}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-4 @2xl:px-5"
      >
        {state.items.length === 0 && state.connected && (
          <div className="m-auto max-w-sm text-center">
            <p className="text-sm font-medium text-fg">
              {t('terminals.conversation.emptyTitle', {
                agent: terminal.label,
              })}
            </p>
            <p className="mt-1 text-sm text-fg-hint">
              {t('terminals.conversation.emptyHint')}
            </p>
            {canInput && (
              <ConversationStarts
                disabled={!state.connected}
                onSay={(text) => void say(text, [])}
              />
            )}
          </div>
        )}
        {state.items.map((item) => (
          <ConversationItemView
            key={item.id}
            item={item}
            canInput={canInput}
            isConnected={state.connected}
            onAnswer={send}
            onOpenChanges={onOpenChanges}
          />
        ))}
        {state.busy && (
          <p
            role="status"
            data-testid="mixing-conversation-working"
            className="text-xs text-fg-hint motion-safe:animate-pulse"
          >
            {t('terminals.conversation.working', { agent: terminal.label })}
          </p>
        )}
      </div>
      {dropped.dragging && (
        <div
          data-testid="mixing-conversation-drop"
          className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-panel/90 text-sm font-medium text-fg"
        >
          {t('terminals.drop.conversationHint')}
        </div>
      )}
      {dropped.failed && (
        <p
          role="alert"
          className="border-t border-line px-3 py-2 text-sm text-fg-hint"
        >
          {t('terminals.drop.failed', { name: dropped.failed })}
        </p>
      )}
      {state.gone === 'refused' && (
        <p className="border-t border-line px-3 py-2 text-sm text-fg-hint">
          {t('terminals.refused')}
        </p>
      )}
      {!state.running ? (
        <TerminalExitBar
          terminal={terminal}
          exitCode={terminal.exitCode}
          canRun={canRun}
          onRestart={onRestart}
          onClose={onClose}
        />
      ) : (
        <Composer
          terminalId={terminal.id}
          takeOver={takeOver}
          agentLabel={terminal.label}
          files={files}
          onRemoveFile={(path) =>
            setFiles((current) => current.filter((each) => each !== path))
          }
          onAttach={dropped.give}
          onSend={(text) => {
            if (!say(text, files)) return false
            setFiles([])
            return true
          }}
          onStop={() => send({ t: 'stop' })}
          busy={state.busy}
          canInput={canInput}
          watching={state.canInput === false}
          connected={state.connected}
          uploading={dropped.uploading > 0}
        />
      )}
    </div>
  )
}
