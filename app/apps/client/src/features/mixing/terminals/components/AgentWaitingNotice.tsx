import { useLocation, useNavigate } from '@tanstack/react-router'
import { Suspense, useState } from 'react'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { usePermissions } from '~/provider/permissions-provider'
import { AgentWaitingCard } from './AgentWaitingCard'
import { TERMINAL_VIEW_PERMISSIONS } from '../constants'
import { useSelectedTerminal } from '../hooks/useSelectedTerminal'
import { useTerminals } from '../hooks/useTerminals'
import { openTerminal } from '../openTerminal'

/**
 * An agent waits on the person (a question it asked, a permission it
 * needs): a notice in the corner on any page, with Answer to open its chat,
 * until it is answered. Later hides it until the agent asks something else;
 * the chat showing it already needs no notice. Mixing's texts load only once
 * there is a notice to show: this stands on every page, from the app's start.
 */
export function AgentWaitingNotice() {
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)
  const list = useTerminals(canWatch)
  const navigate = useNavigate()
  const [later, setLater] = useState<string[]>([])
  const onAgents = useLocation({
    select: ({ pathname, search }) =>
      pathname === '/mixing' && (search as { view?: string }).view === 'agents',
  })
  const shown = useSelectedTerminal()
  const terminal = (list.data?.terminals ?? [])
    .filter(
      (candidate) =>
        candidate.running &&
        candidate.waiting &&
        !later.includes(candidate.waiting.requestId) &&
        !(onAgents && candidate.id === shown),
    )
    .at(-1)
  const waiting = terminal?.waiting
  if (!terminal || !waiting) return null
  return createPagePortal(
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
    </Suspense>,
    document.body,
  )
}
