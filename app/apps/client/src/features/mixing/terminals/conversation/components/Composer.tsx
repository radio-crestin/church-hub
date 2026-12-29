import { ArrowUp, Paperclip, Square, X } from 'lucide-react'
import {
  type KeyboardEvent,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { UnsentMessagesContext } from '../../context/UnsentMessagesContext'

interface ComposerProps {
  terminalId: string
  /** Takes the keyboard once it can be written in (not on a phone, where that opens the phone's own). */
  takeOver: boolean
  agentLabel: string
  /** Files saved in the session, to go with the next message. */
  files: string[]
  onRemoveFile: (path: string) => void
  onAttach: (files: File[]) => void
  /** Returns whether it left: else it stays in the box. */
  onSend: (text: string) => boolean
  onStop: () => void
  busy: boolean
  /** May write. */
  canInput: boolean
  /** The server said this person only watches: the box explains why it is off. */
  watching: boolean
  /** What is written can leave now. */
  connected: boolean
  uploading: boolean
}

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path

/**
 * Where the person writes to the agent: a box that grows with the text
 * (Enter sends on a computer, Shift+Enter is a new line; a phone's Enter
 * is a new line and Send sends), files to attach, and Stop while it works.
 */
export function Composer({
  terminalId,
  takeOver,
  agentLabel,
  files,
  onRemoveFile,
  onAttach,
  onSend,
  onStop,
  busy,
  canInput,
  watching,
  connected,
  uploading,
}: ComposerProps) {
  const { t } = useTranslation('mixing')
  const unsent = useContext(UnsentMessagesContext)
  const [text, setText] = useState(() => unsent.of(terminalId).text)
  const picker = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const touch = useMediaQuery('(pointer: coarse)')
  const canSend =
    canInput &&
    connected &&
    !uploading &&
    (text.trim() !== '' || files.length > 0)

  useEffect(
    () => unsent.keep(terminalId, { text, files }),
    [unsent, terminalId, text, files],
  )

  useEffect(() => {
    if (takeOver && canInput && !touch) box.current?.focus()
  }, [takeOver, canInput, touch])

  const send = () => {
    if (canSend && onSend(text)) setText('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || touch) return
    if (event.nativeEvent.isComposing) return
    event.preventDefault()
    send()
  }

  return (
    <div className="border-t border-line p-2 @2xl:p-3">
      {files.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {files.map((path) => (
            <li
              key={path}
              data-testid="mixing-conversation-attachment"
              className="flex h-8 items-center gap-1 rounded-md border border-line pr-1 pl-2 text-xs text-fg-label max-md:h-11"
            >
              <Paperclip size={12} strokeWidth={1.75} aria-hidden />
              {fileName(path)}
              <button
                type="button"
                aria-label={t('terminals.conversation.removeFile', {
                  name: fileName(path),
                })}
                onClick={() => onRemoveFile(path)}
                className="flex size-6 items-center justify-center rounded text-fg-hint hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:size-11"
              >
                <X size={12} strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-1.5 rounded-xl border border-line bg-panel p-1.5 focus-within:border-focus">
        <button
          type="button"
          aria-label={t('terminals.keys.attach')}
          disabled={!canInput}
          onClick={() => picker.current?.click()}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-50 max-md:size-11"
        >
          <Paperclip size={16} strokeWidth={1.75} aria-hidden />
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          data-testid="mixing-conversation-attach"
          onChange={(event) => {
            onAttach(Array.from(event.target.files ?? []))
            event.target.value = ''
          }}
        />
        <textarea
          ref={box}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          disabled={!canInput}
          rows={1}
          aria-label={t('terminals.conversation.messageLabel', {
            agent: agentLabel,
          })}
          placeholder={
            watching
              ? t('terminals.conversation.watching')
              : t('terminals.conversation.placeholder', { agent: agentLabel })
          }
          data-testid="mixing-conversation-input"
          // 16px on a phone, so it doesn't zoom the page when it takes focus.
          className="field-sizing-content max-h-48 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-base text-fg placeholder:text-fg-hint focus:outline-none md:text-sm max-md:min-h-11 max-md:py-2.5"
        />
        {busy ? (
          <button
            type="button"
            aria-label={t('terminals.conversation.stop')}
            disabled={!canInput}
            onClick={onStop}
            data-testid="mixing-conversation-stop"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-field text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:size-11"
          >
            <Square size={14} strokeWidth={2} fill="currentColor" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            aria-label={t('terminals.conversation.send')}
            disabled={!canSend}
            onClick={send}
            data-testid="mixing-conversation-send"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:bg-field disabled:text-fg-hint max-md:size-11"
          >
            <ArrowUp size={16} strokeWidth={2} aria-hidden />
          </button>
        )}
      </div>
    </div>
  )
}
