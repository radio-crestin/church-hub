/**
 * What a running sidecar and its windows may use (epic CH-259). Each limit
 * sits just above what the app uses today; the task that makes a part
 * lighter lowers its limit here, so nothing grows back unnoticed.
 *
 * Targets the epic heads for: an idle sidecar under 1 % CPU with flat RSS,
 * a first boot under 1 GB, a window with nothing changing making 0 HTTP
 * polls and at most 4 WebSocket messages a minute, going live no slower
 * than today.
 *
 * Today (Linux VM, built client, 30 s phases, T-260): sidecar 0.7-1.2 % CPU
 * alone and 2-3.4 % with the windows, 480-500 MB RSS, the OBS reconnect loop
 * 2-8 WebSocket opens a minute; control 22-26 HTTP requests, 30-46 WS in and
 * 22 out a minute, main thread ~1 %; projector and stage 14 requests, 24-32
 * in and 20 out; first boot 730 MB peak, settled after ~55 s; going live
 * 30-60 ms (a verse after a song once ~500 ms).
 */

/** The phases the resource budgets spec measures, in order. */
export type PhaseName =
  | 'sidecar alone'
  | 'windows idle'
  | 'song live'
  | 'verse live'
  | 'windows closed'

export const WINDOWS = ['control', 'projector', 'stage'] as const
export type WindowName = (typeof WINDOWS)[number]

export interface WindowBudget {
  httpPerMin: number
  wsInPerMin: number
  wsOutPerMin: number
  /** Checked only where timing is (checksTimingBudgets). */
  mainThreadPercent: number
}

export interface PhaseBudget {
  /** Of one core; checked only where timing is (checksTimingBudgets). */
  sidecarCpuPercent: number
  sidecarRssMb: number
  /** Outbound fetches, WebSocket opens and messages per minute. */
  sidecarOutboundPerMin: number
  windows?: Record<WindowName, WindowBudget>
}

const CONTROL: WindowBudget = {
  httpPerMin: 30,
  wsInPerMin: 55,
  wsOutPerMin: 30,
  mainThreadPercent: 6,
}
const SCREEN: WindowBudget = {
  httpPerMin: 18,
  wsInPerMin: 40,
  wsOutPerMin: 26,
  mainThreadPercent: 5,
}
const WINDOW_BUDGETS = { control: CONTROL, projector: SCREEN, stage: SCREEN }

export const PHASE_BUDGETS: Record<PhaseName, PhaseBudget> = {
  'sidecar alone': {
    sidecarCpuPercent: 2,
    sidecarRssMb: 600,
    sidecarOutboundPerMin: 12,
  },
  'windows idle': {
    sidecarCpuPercent: 5,
    sidecarRssMb: 600,
    sidecarOutboundPerMin: 12,
    windows: WINDOW_BUDGETS,
  },
  'song live': {
    sidecarCpuPercent: 5,
    sidecarRssMb: 600,
    sidecarOutboundPerMin: 12,
    windows: WINDOW_BUDGETS,
  },
  'verse live': {
    sidecarCpuPercent: 5,
    sidecarRssMb: 600,
    sidecarOutboundPerMin: 12,
    windows: WINDOW_BUDGETS,
  },
  'windows closed': {
    sidecarCpuPercent: 2,
    sidecarRssMb: 600,
    sidecarOutboundPerMin: 12,
  },
}

/** A fresh install's first boot, until its start-up work settles. */
export const FIRST_BOOT_PEAK_RSS_MB = 850

/**
 * Going live, from the control window's request to the projector showing
 * the slide (median of three), in ms; checked where timing is.
 */
export const GO_LIVE_MS = { song: 250, verse: 250 }

/** The opt-in soak (E2E_SOAK_MINUTES): RSS may not grow more than this. */
export const SOAK_RSS_GROWTH_MB = 40
