import type { SearchAddon } from '@xterm/addon-search'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

interface TerminalSearchProps {
  search: SearchAddon
  onClose: () => void
}

/** Find in the terminal: Enter for the next match, Shift+Enter the one before, Esc closes. */
export function TerminalSearch({ search, onClose }: TerminalSearchProps) {
  const { t } = useTranslation('mixing')
  const [text, setText] = useState('')
  const next = (value = text) => {
    if (value) search.findNext(value, { caseSensitive: false })
  }
  const previous = () => {
    if (text) search.findPrevious(text, { caseSensitive: false })
  }
  const close = () => {
    search.clearDecorations()
    onClose()
  }
  const button =
    'flex size-8 items-center justify-center rounded-md text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:size-11'
  return (
    <div
      data-testid="mixing-terminal-search"
      className="absolute top-2 right-3 z-10 flex items-center gap-1 rounded-[10px] border border-line bg-panel p-1 shadow-popover"
    >
      <input
        autoFocus
        inputMode="search"
        value={text}
        aria-label={t('terminals.search.label')}
        placeholder={t('terminals.search.placeholder')}
        onChange={(event) => {
          setText(event.target.value)
          next(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') close()
          if (event.key === 'Enter') {
            event.preventDefault()
            if (event.shiftKey) previous()
            else next()
          }
        }}
        className="h-8 w-48 rounded-md bg-field px-2 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus max-md:h-11 max-md:text-base"
      />
      <button
        type="button"
        aria-label={t('terminals.search.previous')}
        onClick={previous}
        className={button}
      >
        <ChevronUp size={16} strokeWidth={1.5} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={t('terminals.search.next')}
        onClick={() => next()}
        className={button}
      >
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={t('terminals.search.close')}
        onClick={close}
        className={button}
      >
        <X size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  )
}
