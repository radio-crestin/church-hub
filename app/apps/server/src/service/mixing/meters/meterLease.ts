import { onMeterFrame, syncConsoleMeters } from './consoleMeters'
import { clearMeterWatch, setMeterWatch } from './meterWatches'
import type { MeterSet } from './types'

/** An agent's read keeps the meters streaming this long, so a few reads in a row don't restart them. */
const LEASE_MS = 10_000
/** How long a first read waits for the console's first frame. */
const FIRST_FRAME_MS = 1_500

const leases = new Map<MeterSet, ReturnType<typeof setTimeout>>()

/**
 * Keeps a set streaming for an agent's read for LEASE_MS after its last read,
 * then stops it (no idle traffic); waits for the first frame when there is none yet.
 */
export async function leaseMeters(
  set: MeterSet,
  hasData: () => boolean,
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
  if (running && hasData()) return
  const firstFrame = new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      stop()
      resolve()
    }
    const timer = setTimeout(done, FIRST_FRAME_MS)
    const stop = onMeterFrame((event) => {
      if (event.set === set) done()
    })
  })
  setMeterWatch(id, [set])
  await syncConsoleMeters()
  await firstFrame
}
