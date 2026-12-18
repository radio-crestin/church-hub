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
  'rooms',
  'signal',
] as const

export type AgentArea = (typeof AGENT_AREAS)[number]

export const agentQueryKey = (area: AgentArea, ...rest: unknown[]) =>
  ['mixing', 'agents', area, ...rest] as const

/** An area's write tools' mutations: while one is on its way, the area is read again only once the last settles. */
export const agentWriteKey = (area: AgentArea) =>
  ['mixing', 'agents', 'write', area] as const

export const AGENT_CONNECTION_QUERY_KEY = [
  'mixing',
  'agents',
  'connection',
] as const

export const AGENT_STATUS_QUERY_KEY = ['mixing', 'agents', 'status'] as const

export const AGENT_PERMISSIONS_QUERY_KEY = [
  'mixing',
  'agents',
  'permissions',
] as const
