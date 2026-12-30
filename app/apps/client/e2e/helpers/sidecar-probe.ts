import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The preload a spec's sidecar runs with to be measured (ExtraServer `preload`). */
export const SIDECAR_PROBE_PRELOAD = fileURLToPath(
  new URL('./sidecar-probe.preload.ts', import.meta.url),
)

/** What sidecar-probe.preload.ts writes every second. */
export interface SidecarProbeSample {
  /** When it was written (epoch ms). */
  at: number
  /** When the sidecar's process started running code (epoch ms). */
  startedAt: number
  /** CPU time used so far, every thread, user + system. */
  cpuMs: number
  /** The memory it holds: resident, on a Mac its footprint (heldMemoryMb). */
  rssMb: number
  /** The highest of any sample so far. */
  peakRssMb: number
  /** Outbound fetches, node:http requests, WebSockets opened and their messages, by host. */
  outbound: Record<string, number>
  /** Set when the memory could not be read. */
  error?: string
}

/** Where a sidecar started in `dataDir` writes its probe samples. */
export function sidecarProbeFile(dataDir: string): string {
  return join(dataDir, 'sidecar-probe.json')
}

/** The sidecar's latest sample; null before its first one. Throws when its memory could not be read. */
export function readSidecarProbe(file: string): SidecarProbeSample | null {
  let sample: SidecarProbeSample
  try {
    sample = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
  if (sample.error)
    throw new Error(`the sidecar's memory was not read: ${sample.error}`)
  return sample
}

/** What the sidecar used between two of its samples. */
export interface SidecarUse {
  seconds: number
  /** Of one core. */
  cpuPercent: number
  rssMb: number
  /** Outbound fetches and WebSocket opens and messages per minute, all hosts. */
  outboundPerMin: number
  /** The same, by `fetch <host>` / `http <host>` / `ws <host> open|in|out`. */
  outboundByKey: Record<string, number>
}

export function sidecarUse(
  from: SidecarProbeSample,
  to: SidecarProbeSample,
): SidecarUse {
  const seconds = (to.at - from.at) / 1000
  const perMin = (n: number) => round((n / seconds) * 60)
  const outboundByKey = Object.fromEntries(
    Object.entries(to.outbound)
      .map(([key, n]) => [key, perMin(n - (from.outbound[key] ?? 0))] as const)
      .filter(([, n]) => n > 0),
  )
  return {
    seconds: round(seconds),
    cpuPercent: round(((to.cpuMs - from.cpuMs) / (seconds * 1000)) * 100),
    rssMb: round(to.rssMb),
    outboundPerMin: round(
      Object.values(outboundByKey).reduce((sum, n) => sum + n, 0),
    ),
    outboundByKey,
  }
}

export const round = (n: number) => Math.round(n * 100) / 100
