import { Loader2, Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useWebPageActions } from '../hooks/useWebPageActions'
import {
  addressHasKeyboard,
  useWebPageIdToAddress,
} from '../store/workedWebPage'
import type { OpenWebPage } from '../types'
import { shownAddress } from '../utils/shownAddress'

/**
 * Where the page is, and never another site: who types a password goes by it.
 * As in a browser, an address typed here goes there, and words are searched on
 * Google; what one is typing stays while the page moves on by itself.
 */
export function WebPageAddress({ page }: { page: OpenWebPage }) {
  const { t } = useTranslation('presentation')
  const { act } = useWebPageActions()
  const fieldRef = useRef<HTMLInputElement>(null)
  const shown = shownAddress(page.url)
  const [typed, setTyped] = useState<string | null>(null)
  // Sent from Google's first page, which has no address to show: it stands
  // until the page is somewhere that has.
  const [sent, setSent] = useState('')
  if (sent && shown) setSent('')
  const text = typed ?? (shown || sent)

  const isAsked = useWebPageIdToAddress() === page.id
  useEffect(() => {
    if (!isAsked) return
    fieldRef.current?.focus()
    addressHasKeyboard()
  }, [isAsked])

  return (
    <form
      className="flex h-9 min-w-40 touch:min-w-28 flex-1 items-center gap-2 rounded-[10px] bg-field px-3 focus-within:ring-1 focus-within:ring-inset focus-within:ring-focus"
      onSubmit={(event) => {
        event.preventDefault()
        if (!text.trim() || text === shown) return
        act.mutate(
          { id: page.id, action: 'navigate', address: text },
          {
            onSuccess: () => {
              setSent(text)
              fieldRef.current?.blur()
            },
          },
        )
      }}
    >
      {act.isPending ? (
        <Loader2
          size={14}
          strokeWidth={1.75}
          className="shrink-0 animate-spin text-fg-label"
          aria-hidden
        />
      ) : (
        page.url.startsWith('https:') && (
          <Lock
            size={14}
            strokeWidth={1.75}
            className="shrink-0 text-fg-label"
            aria-hidden
          />
        )
      )}
      <input
        ref={fieldRef}
        type="text"
        enterKeyHint="go"
        autoCapitalize="none"
        value={text}
        aria-label={t('webPage.address')}
        placeholder={t('webPage.searchPlaceholder')}
        data-testid="web-page-address"
        onChange={(event) => setTyped(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={() => setTyped(null)}
        spellCheck={false}
        className="w-full min-w-0 bg-transparent text-sm text-fg-body outline-none placeholder:text-fg-hint"
      />
    </form>
  )
}
