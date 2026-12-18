/**
 * The sidecar probe's sampler (started by sidecar-probe.preload.ts). A thread
 * of its own, so it keeps sampling while the sidecar's main thread is busy
 * (a first boot's migrations and seeding block it for seconds): CPU time and
 * resident memory are the whole process's. It writes a sample every second
 * and keeps the peak memory of samples taken every 250 ms.
 */
import { renameSync, writeFileSync } from 'node:fs'

import type { SidecarProbeSample } from './sidecar-probe'

declare const self: Worker

const file = process.env.SIDECAR_PROBE_FILE as string
const startedAt = Date.now()
let outbound: Record<string, number> = {}
let peakRssMb = 0

self.onmessage = (event: MessageEvent<Record<string, number>>) => {
  outbound = event.data
}

// rss() alone: memoryUsage() also walks the heap, which costs CPU itself.
const rssMb = () => process.memoryUsage.rss() / 1048576

function write() {
  const { user, system } = process.cpuUsage()
  const rss = rssMb()
  peakRssMb = Math.max(peakRssMb, rss)
  const sample: SidecarProbeSample = {
    at: Date.now(),
    startedAt,
    cpuMs: (user + system) / 1000,
    rssMb: rss,
    peakRssMb,
    outbound,
  }
  // Whole files only: the spec never reads one half written. A sample that
  // can't be written is skipped (the next one comes in a second), never a
  // crash of the server under test.
  try {
    writeFileSync(`${file}.tmp`, JSON.stringify(sample))
    renameSync(`${file}.tmp`, file)
  } catch (error) {
    process.stderr.write(`[sidecar-probe] sample not written: ${error}\n`)
  }
}

setInterval(() => {
  peakRssMb = Math.max(peakRssMb, rssMb())
}, 250)
write()
setInterval(write, 1000)
