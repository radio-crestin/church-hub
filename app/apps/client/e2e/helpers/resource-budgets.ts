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
 *
 * The cloud (T-263, CLOUD_BUDGETS: the e2e backend on a fake S3, the PC on
 * cloud sync, 30 s phases). Before: idle 0 bucket writes and 8 ops a
 * minute, the PC 36 requests (6 lease renewals, 30 signalling polls);
 * slides changing every 2 s 28 live-state writes (13.8 KB) a minute; the
 * same state broadcast every second 58 writes (28.7 KB) and 96 PC
 * requests a minute; three phones calling twice rewrote the ~512 KB
 * church state twice (1 MB), and it grew with each. After: idle the same
 * with 3 lease renewals; slides changing 6 writes (2.9 KB) a minute; the
 * same state re-sent 0 writes and no PC request; phones calling 0 state
 * writes, the state's size flat. The PC opens one live stream (was two).
 *
 * T-345 (Linux, settled sidecar, no windows): AI Mixing (CH-268) took it
 * from 334-345 MB to 421-435 MB, past SIDECAR_RSS_MB; its tool catalogue
 * (6,500 Zod schemas) and the MCP SDK loaded at boot. Loaded on first use,
 * it is back at 340-349 MB.
 *
 * T-444 (Linux, windows idle, v0.1.119 and v0.1.120 beside it): v0.1.119
 * 383-400 MB, v0.1.120 453-457 MB, as opening a window loaded that tool
 * catalogue again (the sidebar asked what plays through a tool); without
 * it 402-405 MB, and 332 MB once the start lets go of its page cache.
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

/**
 * The sidecar with no window open: its timers and the socket's pings. It
 * measured 0.59 % on the shared 16-core VM and about 1.4 % on an 8-core one
 * (its own share of a slower core), so 2 % holds on both and still fails on
 * a poll loop come back.
 */
const IDLE_SIDECAR_CPU_PERCENT = 2

/**
 * The memory the sidecar holds once settled (heldMemoryMb): 300-325 MB on
 * Linux and Windows, 230-305 MB on a Mac. The limit is just above Linux's.
 * A Mac's figure moves by up to 70 MB between runs, so there it fails on a
 * large growth; a small one fails on the other two.
 */
const SIDECAR_RSS_MB = 360

export const PHASE_BUDGETS: Record<PhaseName, PhaseBudget> = {
  'sidecar alone': {
    sidecarCpuPercent: IDLE_SIDECAR_CPU_PERCENT,
    sidecarRssMb: SIDECAR_RSS_MB,
    sidecarOutboundPerMin: 4,
  },
  'windows idle': {
    sidecarCpuPercent: 3,
    sidecarRssMb: SIDECAR_RSS_MB,
    sidecarOutboundPerMin: 4,
    windows: IDLE_WINDOWS,
  },
  'song live': {
    sidecarCpuPercent: 3,
    sidecarRssMb: SIDECAR_RSS_MB,
    sidecarOutboundPerMin: 4,
    windows: LIVE_WINDOWS,
  },
  'verse live': {
    sidecarCpuPercent: 3,
    sidecarRssMb: SIDECAR_RSS_MB,
    sidecarOutboundPerMin: 4,
    windows: LIVE_WINDOWS,
  },
  'windows closed': {
    sidecarCpuPercent: IDLE_SIDECAR_CPU_PERCENT,
    sidecarRssMb: SIDECAR_RSS_MB,
    sidecarOutboundPerMin: 4,
  },
}

/**
 * A fresh install's first boot, until its start-up work settles. Until v0.1.129
 * it held the seed files' garbage while it built the search index: 635-764 MB
 * on Linux, by when the collector ran. Freed before that, 508-540 MB.
 */
export const FIRST_BOOT_PEAK_RSS_MB = 600

/**
 * Going live, from the control window's request to the projector showing
 * the slide (median of three), in ms; checked where timing is.
 */
export const GO_LIVE_MS = { song: 250, verse: 250 }

/**
 * The signaling relay (CH-264), with remote access on: requests a minute
 * from the computer's idle room, and ms from a phone's offer to the
 * computer's answer (the slowest of three; checked where timing is).
 * Before, the room polled every 2 s: 32 requests a minute (30 for offers,
 * 2 checks), offers answered after 0.9-2 s. Held by the relay until an
 * offer comes: 2 a minute, answered after 0.3-1 s (VM at 1.6 load a core).
 */
export const RELAY_BUDGET = { idleRequestsPerMin: 4, answerMs: 1500 }

/**
 * The landing page on a wide screen, for a visitor who only reads it
 * (CH-266): MB its host sends in its first 30 s (uncompressed), its demo
 * ready, and CPU % of a core its tab spends once settled. Before, the framed
 * demo filled in its whole library at once: 13.4-14.2 MB, then 105-115 % for
 * about a minute; then it loaded every page of the app ahead: 8.9 MB. Now
 * both wait until the visitor reaches for the app: 6.9 MB, then 2.5 %.
 * `appCoreMb`: the code every page of the app starts with (the `router`
 * chunk). With all of Mixing's screens in it: 0.98 MB; without: 0.69 MB.
 */
export const LANDING_BUDGET = {
  firstLoadMb: 8,
  settledCpuPercent: 15,
  appCoreMb: 0.8,
}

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

/** The phases the cloud bucket spec measures, in order. */
export type CloudPhaseName =
  | 'cloud idle'
  | 'slides changing'
  | 'same state re-sent'
  | 'phones calling'

/**
 * What the backend may do to its bucket a minute, and the church PC to the
 * backend, with the PC on cloud sync (cloud-bucket-budget.api.spec.ts).
 */
export interface CloudBudget {
  bucketWritesPerMin: number
  bucketWrittenKbPerMin: number
  bucketOpsPerMin: number
  /** The PC's fetches and stream opens to the backend. */
  pcToBackendPerMin: number
}

export const CLOUD_BUDGETS: Record<CloudPhaseName, CloudBudget> = {
  // The PC's ~32 signalling polls a minute are CH-264's: its own lease is 3.
  'cloud idle': {
    bucketWritesPerMin: 0,
    bucketWrittenKbPerMin: 0,
    bucketOpsPerMin: 10,
    pcToBackendPerMin: 40,
  },
  // A slide every 2 s: each change goes to the followers, saved every 10 s.
  'slides changing': {
    bucketWritesPerMin: 8,
    bucketWrittenKbPerMin: 6,
    bucketOpsPerMin: 16,
    pcToBackendPerMin: 70,
  },
  'same state re-sent': {
    bucketWritesPerMin: 0,
    bucketWrittenKbPerMin: 0,
    bucketOpsPerMin: 10,
    pcToBackendPerMin: 40,
  },
  // Each call reads the church; none writes it.
  'phones calling': {
    bucketWritesPerMin: 0,
    bucketWrittenKbPerMin: 0,
    bucketOpsPerMin: 40,
    pcToBackendPerMin: 40,
  },
}
