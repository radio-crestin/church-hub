import { cpus, loadavg } from 'node:os'

import type { PhaseName, WindowName } from './resource-budgets'
import {
  readSidecarProbe,
  round,
  type SidecarProbeSample,
  type SidecarUse,
  sidecarUse,
} from './sidecar-probe'
import {
  type MeteredWindow,
  type WindowUse,
  windowMark,
  windowUse,
} from './window-meter'

/** What the sidecar and each open window used over one phase. */
export interface PhaseResult {
  phase: PhaseName
  sidecar: SidecarUse & { rssMaxMb: number }
  windows: Partial<Record<WindowName, WindowUse>>
  /**
   * The machine's busiest 1-minute load average per core over the phase;
   * above ~1 the processes wait for a core and timings stretch. Always 0 on
   * Windows, which has no load average.
   */
  loadPerCore: number
}

const loadPerCore = () => loadavg()[0] / cpus().length

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The sidecar's first sample written after `after` (epoch ms). */
export async function sampleAfter(
  probeFile: string,
  after: number,
): Promise<SidecarProbeSample> {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    const sample = readSidecarProbe(probeFile)
    if (sample && sample.at > after) return sample
    await sleep(100)
  }
  throw new Error(`the sidecar wrote no probe sample to ${probeFile}`)
}

/**
 * Measures `seconds` of the app as it stands: the sidecar's CPU, memory and
 * outbound traffic (its probe samples) and each window's traffic and
 * main-thread time (CDP).
 */
export async function measurePhase(
  phase: PhaseName,
  probeFile: string,
  windows: MeteredWindow[],
  seconds: number,
): Promise<PhaseResult> {
  const loadAtStart = loadPerCore()
  const from = await sampleAfter(probeFile, Date.now())
  const marks = await Promise.all(windows.map(windowMark))
  let rssMaxMb = from.rssMb
  const end = from.at + seconds * 1000
  while (Date.now() < end) {
    await sleep(Math.min(1000, end - Date.now()))
    rssMaxMb = Math.max(rssMaxMb, readSidecarProbe(probeFile)?.rssMb ?? 0)
  }
  const ends = await Promise.all(windows.map(windowMark))
  const to = await sampleAfter(probeFile, end)
  return {
    phase,
    sidecar: { ...sidecarUse(from, to), rssMaxMb: round(rssMaxMb) },
    windows: Object.fromEntries(
      windows.map((window, i) => [window.name, windowUse(marks[i], ends[i])]),
    ),
    loadPerCore: round(Math.max(loadAtStart, loadPerCore())),
  }
}
