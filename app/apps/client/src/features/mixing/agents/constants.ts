/**
 * Agents' data in Mixing, by area: `['mixing', 'agents', <area>, …]`. A
 * `mixing_changed` ping whose `what` is the area re-reads only that area.
 */
export const AGENT_AREAS = [
  'playbooks',
  'memory',
  'notes',
  'pages',
  'analysis',
  'map',
  'proposals',
  'rooms',
  'performers',
  'stage',
  'equipment',
  'setup',
  'obs_sync',
  'ringout',
  'agent_pane',
  'signal',
  'recordings',
  // The broadcast mix (CH-299): its setup and status, read again on its own ping.
  'broadcast',
  // The console's input channels read live (room_list_inputs): no ping reads
  // them again, only opening the stage or its Refresh (no idle OSC traffic).
  'inputs',
] as const

export type AgentArea = (typeof AGENT_AREAS)[number]

export const agentQueryKey = (area: AgentArea, ...rest: unknown[]) =>
  ['mixing', 'agents', area, ...rest] as const

export const AGENT_CONNECTION_QUERY_KEY = [
  'mixing',
  'agents',
  'connection',
] as const

export const AGENT_STATUS_QUERY_KEY = ['mixing', 'agents', 'status'] as const

export const AGENT_THINKING_QUERY_KEY = [
  'mixing',
  'agents',
  'thinking',
] as const

export const AGENT_PERMISSIONS_QUERY_KEY = [
  'mixing',
  'agents',
  'permissions',
] as const

/** What plays through the console, for any page (fetchPlayback): read again on the `playback` and `recordings` pings. */
export const PLAYBACK_QUERY_KEY = agentQueryKey('recordings', 'playback')

/** Where Codex says how to install or update it. */
export const CODEX_INSTALL_URL = 'https://learn.chatgpt.com/docs/codex/cli'
