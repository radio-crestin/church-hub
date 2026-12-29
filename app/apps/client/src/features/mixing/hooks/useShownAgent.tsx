import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from 'react'

/** The agent whose session the Agents view shows. */
export interface ShownAgent {
  sessionId: string
  /** Its name to read ("Claude"). */
  label: string
  /** Its name in the change log ("Claude Code"). */
  loggedAs: string
}

/** Whose changes the Changes pane lists beside the Agents view: the shown session's, all its agent's, or everyone's. */
export const CHANGE_SCOPES = ['session', 'agent', 'everyone'] as const
export type ChangeScope = (typeof CHANGE_SCOPES)[number]

interface ShownAgentState {
  /** Null when no agent's session is shown (none runs, or a shell is). */
  agent: ShownAgent | null
  setAgent: (agent: ShownAgent | null) => void
  scope: ChangeScope
  setScope: (scope: ChangeScope) => void
}

const ShownAgentContext = createContext<ShownAgentState | null>(null)

/** The Agents view says whose session it shows; the Changes pane beside it lists what that agent changed. */
export function ShownAgentProvider({ children }: { children: ReactNode }) {
  const [agent, setAgent] = useState<ShownAgent | null>(null)
  const [scope, setScope] = useState<ChangeScope>('everyone')
  const value = useMemo(
    () => ({ agent, setAgent, scope, setScope }),
    [agent, scope],
  )
  return (
    <ShownAgentContext.Provider value={value}>
      {children}
    </ShownAgentContext.Provider>
  )
}

export function useShownAgent(): ShownAgentState {
  const state = useContext(ShownAgentContext)
  if (!state) throw new Error('useShownAgent needs a ShownAgentProvider')
  return state
}
