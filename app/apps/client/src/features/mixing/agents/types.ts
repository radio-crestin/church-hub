/** How an agent on this computer connects (GET /api/mixing/agents/connection). */
export interface AgentConnection {
  url: string
  token: string
  stdio: {
    command: string
    args: string[]
    env: Record<string, string>
    temporary: boolean
  }
}

/** The agents Settings › Mixing › AI agents lists, each with its setup. */
export type AgentClient = 'claude-code' | 'codex' | 'claude-desktop'

/** The agents Church Hub finds and connects itself: command-line programs. */
export type CliAgent = Exclude<AgentClient, 'claude-desktop'>

/** One agent's state (GET /api/mixing/agents/status). */
export interface AgentStatus {
  id: AgentClient
  /** null: an app Church Hub doesn't look for (Claude Desktop). */
  installed: boolean | null
  connected: boolean | null
  /** It changed the mix in the last two minutes. */
  active: boolean
  lastChangeAt: number | null
}

export interface AgentStatuses {
  agents: AgentStatus[]
  /** An administrator at the Church Hub computer: Connect works. */
  canConnect: boolean
}

/** One control an agent highlights in Map mode. */
export interface MappedControl {
  /** `channel:3`, `send:1:5`, `main`. */
  key: string
  target: import('../types').MixTarget
  param: string | null
}

/** What an agent (or a playbook step) is about to touch, and its proposed values (map_status). */
export interface MapHighlight {
  id: string
  agent: string | null
  reason: string
  /** The mixer it acts on; null with no console chosen. */
  target: import('../types').MixerTag | null
  controls: MappedControl[]
  changes: import('../types').MixValue[]
  /** The saved proposal its values are (decided like any other); null when it only shows controls. */
  proposalId: string | null
  playbookId: string | null
  step: number | null
  status: 'showing' | 'pending' | 'applied' | 'dismissed'
  groupId: string | null
  skipped: number
  at: number
}

/** What the app pushes to a live page while it is on screen. */
export type LiveSource = 'levels' | 'state' | 'changes'

/** An agent's page as tools list it (page_list, page_read without source). */
export interface AgentPage {
  id: string
  title: string
  kind: 'html' | 'jsx'
  version: number
  author: { kind: 'agent' | 'user'; agent: string | null }
  createdAt: number
  updatedAt: number
  shownAt: number | null
  live: { sources: LiveSource[]; startedAt: number; stoppedAt?: number } | null
  /** A page a program on the Church Hub computer serves: where it opens, under Church Hub's address. */
  path: string | null
  errors: { at: number; version: number; message: string }[]
}

/** page_read: the page with its source and data. */
export interface AgentPageSource extends AgentPage {
  source: string
  data: unknown
}
