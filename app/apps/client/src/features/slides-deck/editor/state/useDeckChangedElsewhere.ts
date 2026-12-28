import { useEffect, useRef } from 'react'

import { useOnPageReturn } from '~/hooks/useOnPageReturn'
import type { SlideDeck } from '../../types'

interface DeckChangedElsewhereInput {
  /** The deck in the editor. */
  deck: SlideDeck
  /** The deck as last loaded from the server. */
  serverDeck: SlideDeck
  isSaved: boolean
  onChanged: () => void
}

/**
 * The editor loads its deck once and saves it whole. Back on a page left for
 * a while, it could save an old deck over what someone else changed: the first
 * different deck the server sends after the return is told to `onChanged`.
 */
export function useDeckChangedElsewhere({
  deck,
  serverDeck,
  isSaved,
  onChanged,
}: DeckChangedElsewhereInput) {
  const isBack = useRef(false)
  useOnPageReturn(() => {
    isBack.current = true
  })

  const leftWith = useRef(serverDeck)
  useEffect(() => {
    if (serverDeck === leftWith.current) return
    leftWith.current = serverDeck
    if (!isBack.current || !isSaved) return
    isBack.current = false
    if (JSON.stringify(serverDeck) !== JSON.stringify(deck)) onChanged()
  }, [serverDeck, isSaved, deck, onChanged])
}
