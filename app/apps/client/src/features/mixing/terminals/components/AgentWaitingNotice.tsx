import { useNavigate } from '@tanstack/react-router'
import { Suspense, useState } from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { usePermissions } from '~/provider/permissions-provider'
import { AgentWaitingCard } from './AgentWaitingCard'
import { TERMINAL_VIEW_PERMISSIONS } from '../constants'
import { useTerminalOnScreen } from '../hooks/useTerminalOnScreen'
import { useTerminals } from '../hooks/useTerminals'
import { openTerminal } from '../openTerminal'

/**
 * An agent waits on the person (a question it asked, a permission it
 * needs): a notice in the corner on any page, with Answer to open its chat,
 * until it is answered. Later hides it until the agent asks something else;
 * the chat showing it already needs no notice, but in a sheet that lies over
 * it (`isOverChat`), which is above every page. Mixing's texts load only once
 * there is a notice to show: this stands on every page, from the app's start.
 */
export function AgentWaitingNotice({ isOverChat = false }) {
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)
  const list = useTerminals(canWatch)
  const navigate = useNavigate()
  const [later, setLater] = useState<string[]>([])
  const onScreen = useTerminalOnScreen()
  const terminal = (list.data?.terminals ?? [])
    .filter(
      (candidate) =>
        candidate.running &&
        candidate.waiting &&
        !later.includes(candidate.waiting.requestId) &&
        (candidate.id === onScreen) === isOverChat,
    )
    .at(-1)
  const waiting = terminal?.waiting
  if (!terminal || !waiting) return null
  const card = (
    <Suspense fallback={null}>
      <AgentWaitingCard
        agent={terminal.label}
        waiting={waiting}
        onAnswer={() => {
          openTerminal(terminal.id)
          void navigate({ to: '/mixing', search: { view: 'agents' } })
        }}
        onLater={() => setLater((now) => [...now, waiting.requestId])}
      />
    </Suspense>
  )
  return isOverChat ? card : createPagePortal(card, document.body)
}
