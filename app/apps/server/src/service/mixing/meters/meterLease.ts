import { onMeterFrame, syncConsoleMeters } from './consoleMeters'
import { clearMeterWatch, setMeterWatch } from './meterWatches'
import type { MeterSet } from './types'

/** An agent's read keeps the meters streaming this long, so a few reads in a row don't restart them. */
const LEASE_MS = 10_000
/** How long a first read waits for what it reads: a console may lack a bank. */
const FIRST_READ_MS = 1_500

const leases = new Map<MeterSet, ReturnType<typeof setTimeout>>()

/**
 * Keeps a set streaming for an agent's read for LEASE_MS after its last read,
 * then stops it (no idle traffic); waits until it has all it reads (`hasAll`), since each bank comes on its own.
 */
export async function leaseMeters(
  set: MeterSet,
  hasAll: () => boolean,
): Promise<void> {
  const id = `agent:${set}`
  const running = leases.get(set)
  if (running) clearTimeout(running)
  leases.set(
    set,
    setTimeout(() => {
      leases.delete(set)
      clearMeterWatch(id)
      void syncConsoleMeters()
    }, LEASE_MS),
  )
  // A console that reconnected since the last read streams again, but has no frame yet.
  if (running && hasAll()) return
  const arrived = new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      stop()
      resolve()
    }
    const timer = setTimeout(done, FIRST_READ_MS)
    const stop = onMeterFrame((event) => {
      if (event.set === set && hasAll()) done()
    })
  })
  setMeterWatch(id, [set])
  await syncConsoleMeters()
  await arrived
}
