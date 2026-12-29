import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import type { WebPageInput } from '../types'
import { keyInput } from '../utils/keyInput'

interface WebPageKeyboardProps {
  ref?: Ref<HTMLTextAreaElement>
  send: (input: WebPageInput) => void
  onEscape: () => void
  onFocusChange: (hasKeys: boolean) => void
  className?: string
}

/**
 * Takes the keyboard for the page: a field of its own, so every layout, dead
 * key and phone keyboard writes as it does anywhere. What it gets goes to the
 * page at once and the field stays empty; Escape stays the app's.
 */
export function WebPageKeyboard({
  ref,
  send,
  onEscape,
  onFocusChange,
  className = '',
}: WebPageKeyboardProps) {
  const { t } = useTranslation('presentation')
  const sendText = (field: HTMLTextAreaElement) => {
    if (field.value) send({ kind: 'text', text: field.value })
    field.value = ''
  }
  return (
    <textarea
      ref={ref}
      aria-label={t('webPage.typeOnPage')}
      data-testid="web-page-keyboard"
      autoCapitalize="none"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      rows={1}
      className={className}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      onKeyDown={(event) => {
        // Nothing typed here is a shortcut of the app's, but Escape.
        event.stopPropagation()
        if (event.key === 'Escape') {
          event.preventDefault()
          return onEscape()
        }
        const input = event.nativeEvent.isComposing ? null : keyInput(event)
        if (!input) return
        event.preventDefault()
        send(input)
      }}
      onInput={(event) => {
        if (!(event.nativeEvent as InputEvent).isComposing) {
          sendText(event.currentTarget)
        }
      }}
      onCompositionEnd={(event) => sendText(event.currentTarget)}
    />
  )
}
