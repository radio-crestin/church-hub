import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { WebPageInput, WebPageKey } from '../types'

const press = (key: WebPageKey): WebPageInput => ({
  kind: 'key',
  key,
  shift: false,
  command: false,
})

/**
 * A phone's keyboard for the page: what is written here appears on the page as
 * it is written. Phone keyboards change words after the fact (a suggestion, a
 * correction), so the page is given what differs from before.
 */
export function WebPageTypingField({
  send,
}: {
  send: (input: WebPageInput) => void
}) {
  const { t } = useTranslation('presentation')
  const writtenRef = useRef('')

  const write = (value: string) => {
    const before = [...writtenRef.current]
    const now = [...value]
    let same = 0
    while (same < before.length && before[same] === now[same]) same++
    for (let i = same; i < before.length; i++) send(press('Backspace'))
    const added = now.slice(same).join('')
    if (added) send({ kind: 'text', text: added })
    writtenRef.current = value
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        send(press('Enter'))
        writtenRef.current = ''
        event.currentTarget.reset()
      }}
    >
      <label className="block">
        <span className="block pb-1.5 text-xs text-fg-hint">
          {t('webPage.typingHint')}
        </span>
        <input
          type="text"
          // Opened by the keyboard button, for typing at once.
          autoFocus
          autoCapitalize="none"
          autoComplete="off"
          enterKeyHint="go"
          data-testid="web-page-typing"
          onChange={(event) => write(event.target.value)}
          className="h-11 w-full rounded-[10px] bg-field px-3 text-base text-fg outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
        />
      </label>
    </form>
  )
}
