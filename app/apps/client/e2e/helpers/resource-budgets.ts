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
 * 30-60 ms (a verse after a song once ~500 ms). With nothing changing, no
 * window restyles or lays out (0 %) or runs a task over 50 ms.
 *
 * After T-261 (the sidecar quiet when idle): sidecar 0.4-0.5 % CPU alone,
 * 2.3-2.5 % with the windows (their polling: CH-262), 360-375 MB RSS, the
 * missing OBS tried 2 times a minute at first and ever less; first boot
 * 680 MB peak (with the song updates' first check, not measured here:
 * 850-930 MB, was 2 GB).
 *
 * After T-262 (windows get pushed updates): every window idle makes 0 HTTP
 * requests and 2 WebSocket messages each way a minute (control was 22 / 30
 * / 22, each screen 14 / 24 / 20), the screens read nothing over HTTP with
 * a song or a verse live, and the sidecar with its windows takes 0.9-1.9 %
 * CPU (was 1.9-2.9 %).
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
  /** The rest are checked only where timing is (checksTimingBudgets). */
  mainThreadPercent: number
  /** Parts of the main thread's time: restyling and laying out the page. */
  recalcStylePercent: number
  layoutPercent: number
  /** No task may hold the main thread longer (ms). */
  longestTaskMs: number
}

export interface PhaseBudget {
  /** Of one core; checked only where timing is (checksTimingBudgets). */
  sidecarCpuPercent: number
  sidecarRssMb: number
  /** Outbound fetches, WebSocket opens and messages per minute. */
  sidecarOutboundPerMin: number
  windows?: Record<WindowName, WindowBudget>
}

/**
 * A window with nothing changing: no HTTP at all, only the socket's ping
 * (one each way every 30 s; a 30 s phase may catch two).
 */
const IDLE_WINDOW: WindowBudget = {
  httpPerMin: 0,
  wsInPerMin: 4,
  wsOutPerMin: 4,
  mainThreadPercent: 3,
  recalcStylePercent: 1,
  layoutPercent: 1,
  longestTaskMs: 200,
}
const IDLE_WINDOWS = {
  control: IDLE_WINDOW,
  projector: IDLE_WINDOW,
  stage: IDLE_WINDOW,
}
/**
 * After going live (its own fetches settled): the control window may read a
 * query or two a component mounted with (the usage-data consent); the
 * screens read nothing.
 */
const LIVE_WINDOWS = {
  control: { ...IDLE_WINDOW, httpPerMin: 4 },
  projector: IDLE_WINDOW,
  stage: IDLE_WINDOW,
}

export const PHASE_BUDGETS: Record<PhaseName, PhaseBudget> = {
  'sidecar alone': {
    sidecarCpuPercent: 1,
    sidecarRssMb: 450,
    sidecarOutboundPerMin: 4,
  },
  'windows idle': {
    sidecarCpuPercent: 3,
    sidecarRssMb: 450,
    sidecarOutboundPerMin: 4,
    windows: IDLE_WINDOWS,
  },
  'song live': {
    sidecarCpuPercent: 3,
    sidecarRssMb: 450,
    sidecarOutboundPerMin: 4,
    windows: LIVE_WINDOWS,
  },
  'verse live': {
    sidecarCpuPercent: 3,
    sidecarRssMb: 450,
    sidecarOutboundPerMin: 4,
    windows: LIVE_WINDOWS,
  },
  'windows closed': {
    sidecarCpuPercent: 1,
    sidecarRssMb: 450,
    sidecarOutboundPerMin: 4,
  },
}

/** A fresh install's first boot, until its start-up work settles. */
export const FIRST_BOOT_PEAK_RSS_MB = 750

/**
 * Going live, from the control window's request to the projector showing
 * the slide (median of three), in ms; checked where timing is.
 */
export const GO_LIVE_MS = { song: 250, verse: 250 }

/** The opt-in soak (E2E_SOAK_MINUTES): RSS may not grow more than this. */
export const SOAK_RSS_GROWTH_MB = 40

/**
 * Opening a presentation's template picker (24 thumbnails fitting their
 * text). With the fix for #465's `:root:has()` (every DOM change restyled
 * the whole page): longest task ~280 ms, ~120 ms restyling, quiet after
 * ~1 s. Without it: 2.8 s, 7.4 s and 8.6 s. Checked on any machine: a
 * freeze stays several times over these even when the cores are busy.
 * Target: no task over 200 ms.
 */
export const PICKER_BUDGET = {
  longestTaskMs: 1000,
  recalcStyleMs: 1000,
  openMs: 3000,
}
