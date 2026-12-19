import type { HostedStatus } from './types'
import { round } from '../effects/round'

const STATE_TEXT: Record<HostedStatus['state'], string> = {
  starting: 'loading',
  running: 'running',
  crashed: 'crashed',
  failed: 'failed',
}

/** What an effect running an installed plug-in reports: its state, and the real-time check (live and at load). */
export function describeHosted(
  hosted: HostedStatus | undefined,
  sampleRate: number,
) {
  if (!hosted) return { state: 'loading', message: 'The plug-in is starting.' }
  const probe = hosted.loaded?.probe
  return {
    state: STATE_TEXT[hosted.state],
    ...(hosted.message && { message: hosted.message }),
    ...(hosted.crashes !== undefined && { crashes: hosted.crashes }),
    ...(hosted.restarting !== undefined && { restarting: hosted.restarting }),
    ...(hosted.loaded && {
      layout: hosted.loaded.layout,
      hasEditor: hosted.loaded.hasEditor,
      paramCount: hosted.loaded.paramCount,
    }),
    editorOpen: hosted.editorOpen,
    latencyMs: round((hosted.latency / sampleRate) * 1000),
    realtime: {
      /** The plug-in's own time, % of each block. */
      cpu: {
        average: round(hosted.pluginCpu),
        peak: round(hosted.pluginCpuPeak),
      },
      lateBlocks: hosted.lateBlocks,
      blocks: hosted.blocks,
      allocations: hosted.allocations,
      probe: probe
        ? {
            cpu: {
              average: round(probe.averagePercent),
              peak: round(probe.peakPercent),
            },
            allocations: probe.allocations,
            blocks: probe.blocks,
          }
        : null,
    },
  }
}
