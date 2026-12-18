import { listConsoleSetups } from './store/listConsoleSetups'
import type { MonitorKind } from './types'
import { requireRoom } from '../memory'

const key = (name: string) => name.trim().toLowerCase()

/**
 * The monitor the last applied console setup gave a performer of this name:
 * the one it was told, else the monitor bus it planned for them.
 */
export function lastSetupMonitor(
  name: string,
): { kind?: MonitorKind; bus?: number } | undefined {
  const setup = listConsoleSetups(requireRoom().id)
    .filter((s) => s.status === 'applied')
    .sort((a, b) => (b.appliedAt ?? 0) - (a.appliedAt ?? 0))[0]
  if (!setup) return undefined
  const given = setup.request.performers?.find((p) => key(p.name) === key(name))
  if (given)
    return { kind: given.monitor, ...(given.bus && { bus: given.bus }) }
  const planned = setup.plan.buses.find(
    (b) =>
      b.kind === 'monitor' &&
      b.performer !== undefined &&
      key(b.performer) === key(name),
  )
  return planned
    ? { kind: planned.monitor ?? 'wedge', bus: planned.bus }
    : undefined
}
