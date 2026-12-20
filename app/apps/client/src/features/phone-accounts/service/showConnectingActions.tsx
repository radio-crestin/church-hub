import { Suspense } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { ConnectingActions } from '../components/ConnectingActions'

let root: Root | null = null

/**
 * Puts Cancel and Change account on the start-up card while the phone
 * connects to its computer (index.html's loading page, drawn before the
 * app): last in the card, under a failure's Try again too.
 */
export function showConnectingActions(): void {
  const card = document.getElementById('loading-content')
  if (!card || root) return
  const slot = document.createElement('div')
  slot.style.order = '1'
  card.append(slot)
  root = createRoot(slot)
  root.render(
    <Suspense fallback={null}>
      <ConnectingActions />
    </Suspense>,
  )
}

/** The phone connected: the card's actions go with it. */
export function hideConnectingActions(): void {
  root?.unmount()
  root = null
}
