import { writeFileSync } from 'node:fs'
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { goLiveLatency } from './helpers/go-live-latency'
import { measurePhase, type PhaseResult } from './helpers/measure-phase'
import { openTemplatePicker } from './helpers/open-template-picker'
import {
  FIRST_BOOT_PEAK_RSS_MB,
  GO_LIVE_MS,
  PHASE_BUDGETS,
  type PhaseName,
  PICKER_BUDGET,
  SOAK_RSS_GROWTH_MB,
  WINDOWS,
} from './helpers/resource-budgets'
import {
  readSidecarProbe,
  round,
  SIDECAR_PROBE_PRELOAD,
  sidecarProbeFile,
  sidecarUse,
} from './helpers/sidecar-probe'
import {
  checksTimingBudgets,
  MAX_LOAD_PER_CORE,
} from './helpers/timing-budgets'
import { type MeteredWindow, openMeteredWindow } from './helpers/window-meter'

/**
 * How light the app runs (epic CH-259): a sidecar with its control,
 * projector and stage windows open, idle, with a song live, a verse live,
 * and with the windows closed. Each phase's CPU, memory and traffic must
 * stay within helpers/resource-budgets.ts, and going live must stay fast.
 * E2E_RESOURCE_PHASE_SECONDS sets each phase's length (30 s); the soak
 * (E2E_SOAK_MINUTES=120) repeats the cycle and holds RSS flat.
 */

const PHASE_SECONDS = Number(process.env.E2E_RESOURCE_PHASE_SECONDS ?? 30)
// Rates are whole requests over the phase: in 10 s one request is 6/min, so
// a window's steady 14/min reads as 12 or 18. From 30 s on it's 2/min.
const MIN_PHASE_SECONDS = 30
if (PHASE_SECONDS < MIN_PHASE_SECONDS) {
  throw new Error(
    `E2E_RESOURCE_PHASE_SECONDS must be at least ${MIN_PHASE_SECONDS}: shorter phases are too coarse to check budgets`,
  )
}
const SOAK_MINUTES = Number(process.env.E2E_SOAK_MINUTES ?? 0)
/** A fresh install's start-up work is over once a 10 s stretch uses less. */
const SETTLED_CPU_PERCENT = 2
const SETTLE_STRETCH_MS = 10_000
const SETTLE_TIMEOUT_MS = 180_000

const server = new ExtraServer()
const probeFile = () => sidecarProbeFile(server.dataDir)
let api: APIRequestContext

const WINDOWS_START_MS = 10_000
const GO_LIVE_SETTLE_MS = 5_000
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A fresh install's first boot, until its start-up work settled. */
interface FirstBoot {
  peakRssMb: number
  /** From the process's start to the 10 s stretch that settled it. */
  settledSeconds: number
}

/** Waits for a fresh install's start-up work (seeding, indexes) to settle. */
async function settledFirstBoot(): Promise<FirstBoot> {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS
  let before = readSidecarProbe(probeFile())
  while (Date.now() < deadline) {
    await sleep(SETTLE_STRETCH_MS)
    const now = readSidecarProbe(probeFile())
    if (
      before &&
      now &&
      now.at > before.at &&
      sidecarUse(before, now).cpuPercent < SETTLED_CPU_PERCENT
    ) {
      return {
        peakRssMb: round(now.peakRssMb),
        settledSeconds: round((now.at - now.startedAt) / 1000),
      }
    }
    before = now
  }
  throw new Error(`start-up work didn't settle in ${SETTLE_TIMEOUT_MS} ms`)
}

async function createScreen(type: 'primary' | 'stage'): Promise<number> {
  const response = await api.post('/api/screens', {
    data: { name: `Budget ${type}`, type },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).data.id
}

async function createSong(marker: string): Promise<number> {
  const response = await api.post('/api/songs', {
    data: {
      title: `Budget ${marker}`,
      slides: [0, 1, 2, 3].map((sortOrder) => ({
        content: `<p>${marker} strofa ${sortOrder}</p><p>Mărire Ție, Doamne</p>`,
        sortOrder,
      })),
    },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).data.id
}

const verse = (marker: string, index: number) => ({
  verseId: 9138 + index,
  reference: `Ioan 3:${16 + index}`,
  text: `${marker} Fiindcă atât de mult a iubit Dumnezeu lumea`,
  translationAbbreviation: 'VDC',
  bookName: 'Ioan',
  translationId: 1,
  bookId: 43,
  bookCode: 'JHN',
  chapter: 3,
  currentVerseIndex: 15 + index,
})

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/** A desktop-sized browser window logged in to the measured sidecar. */
async function newAppContext(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
    viewport: { width: 1600, height: 900 },
  })
}

interface Cycle {
  phases: PhaseResult[]
  goLiveMs: { song: number[]; verse: number[] }
}

/**
 * One cycle: the sidecar alone, the three windows open and idle, a song
 * live, a verse live, the windows closed again; each phase measured.
 */
async function runCycle(
  browser: Browser,
  screens: { primary: number; stage: number },
  cycleNumber: number,
): Promise<Cycle> {
  const phases: PhaseResult[] = []
  const goLiveMs: Cycle['goLiveMs'] = { song: [], verse: [] }
  const measure = async (phase: PhaseName, windows: MeteredWindow[]) => {
    const result = await measurePhase(
      phase,
      probeFile(),
      windows,
      PHASE_SECONDS,
    )
    process.stdout.write(`[resource-budgets] ${JSON.stringify(result)}\n`)
    phases.push(result)
  }

  await measure('sidecar alone', [])
  const context = await newAppContext(browser)
  try {
    const control = await openMeteredWindow(context, 'control', '/present')
    const projector = await openMeteredWindow(
      context,
      'projector',
      `/screen/${screens.primary}`,
    )
    const stage = await openMeteredWindow(
      context,
      'stage',
      `/screen/${screens.stage}`,
    )
    const windows = [control, projector, stage]
    // The windows' own start (first fetches, fonts) is not their idle use.
    await sleep(WINDOWS_START_MS)
    await measure('windows idle', windows)
    // A mixing tool's first call loads the whole tool catalogue, about 45 MB
    // of the sidecar: no page may call one just by being open (CH-444).
    for (const { name, counts } of windows) {
      expect
        .soft(
          Object.keys(counts.byKind).filter((kind) =>
            kind.includes('/api/mixing/tools/'),
          ),
          `windows idle: ${name} calls no mixing tool`,
        )
        .toEqual([])
    }

    for (const n of [1, 2, 3]) {
      const marker = `CantareBuget${cycleNumber}x${n}`
      const songId = await createSong(marker)
      goLiveMs.song.push(
        await goLiveLatency(
          control.page,
          projector.page,
          '/api/presentation/temporary-song',
          { songId },
          marker,
        ),
      )
    }
    // Going live fetches the slide in each window; that's the go-live's cost,
    // not the live phase's, and a short phase would count it at 6/min each.
    await sleep(GO_LIVE_SETTLE_MS)
    await measure('song live', windows)

    for (const n of [1, 2, 3]) {
      const marker = `VersetBuget${cycleNumber}x${n}`
      goLiveMs.verse.push(
        await goLiveLatency(
          control.page,
          projector.page,
          '/api/presentation/temporary-bible',
          verse(marker, n),
          marker,
        ),
      )
    }
    await sleep(GO_LIVE_SETTLE_MS)
    await measure('verse live', windows)
  } finally {
    await context.close()
  }
  await measure('windows closed', [])
  return { phases, goLiveMs }
}

/**
 * Whether a phase's timings (CPU %, main-thread %, going live) mean anything:
 * on a machine whose cores are all taken (other tests, other worktrees) they
 * measure the wait for a core, not the app. Counts are checked regardless.
 */
function timingIsMeasurable({ phase, loadPerCore }: PhaseResult) {
  if (!checksTimingBudgets) return false
  if (loadPerCore <= MAX_LOAD_PER_CORE) return true
  test.info().annotations.push({
    type: 'timing not checked',
    description: `${phase}: machine load ${loadPerCore} per core (over ${MAX_LOAD_PER_CORE})`,
  })
  return false
}

/** Checks every phase against its budget; reports all broken ones at once. */
function expectWithinBudgets({ phases, goLiveMs }: Cycle) {
  const timed = new Map(phases.map((p) => [p.phase, timingIsMeasurable(p)]))
  for (const { phase, sidecar, windows } of phases) {
    const budget = PHASE_BUDGETS[phase]
    if (timed.get(phase)) {
      expect
        .soft(sidecar.cpuPercent, `${phase}: sidecar CPU %`)
        .toBeLessThanOrEqual(budget.sidecarCpuPercent)
    }
    expect
      .soft(sidecar.rssMaxMb, `${phase}: sidecar RSS (MB)`)
      .toBeLessThanOrEqual(budget.sidecarRssMb)
    expect
      .soft(
        sidecar.outboundPerMin,
        `${phase}: sidecar outbound/min ${JSON.stringify(sidecar.outboundByKey)}`,
      )
      .toBeLessThanOrEqual(budget.sidecarOutboundPerMin)
    for (const name of WINDOWS) {
      const use = windows[name]
      const limit = budget.windows?.[name]
      if (!use || !limit) continue
      const kinds = JSON.stringify(use.byKind)
      expect
        .soft(use.httpPerMin, `${phase}: ${name} HTTP requests/min ${kinds}`)
        .toBeLessThanOrEqual(limit.httpPerMin)
      expect
        .soft(
          use.wsInPerMin,
          `${phase}: ${name} WebSocket messages in/min ${kinds}`,
        )
        .toBeLessThanOrEqual(limit.wsInPerMin)
      expect
        .soft(
          use.wsOutPerMin,
          `${phase}: ${name} WebSocket messages out/min ${kinds}`,
        )
        .toBeLessThanOrEqual(limit.wsOutPerMin)
      if (timed.get(phase)) {
        expect
          .soft(use.mainThreadPercent, `${phase}: ${name} main thread busy %`)
          .toBeLessThanOrEqual(limit.mainThreadPercent)
        expect
          .soft(use.recalcStylePercent, `${phase}: ${name} style recalc %`)
          .toBeLessThanOrEqual(limit.recalcStylePercent)
        expect
          .soft(use.layoutPercent, `${phase}: ${name} layout %`)
          .toBeLessThanOrEqual(limit.layoutPercent)
        expect
          .soft(use.longestTaskMs, `${phase}: ${name} longest task (ms)`)
          .toBeLessThanOrEqual(limit.longestTaskMs)
      }
    }
  }
  if (timed.get('song live')) {
    expect
      .soft(
        median(goLiveMs.song),
        `going live with a song (ms): ${goLiveMs.song}`,
      )
      .toBeLessThanOrEqual(GO_LIVE_MS.song)
  }
  if (timed.get('verse live')) {
    expect
      .soft(
        median(goLiveMs.verse),
        `going live with a verse (ms): ${goLiveMs.verse}`,
      )
      .toBeLessThanOrEqual(GO_LIVE_MS.verse)
  }
}

test.describe
  .serial('Resource budgets', () => {
    let firstBoot: FirstBoot
    let screens: { primary: number; stage: number }

    test.beforeAll(async () => {
      await server.start(
        {
          SIDECAR_PROBE_FILE: probeFile(),
          // Offline, like the suite's server: the library checks run on demand.
          CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
        },
        { preload: SIDECAR_PROBE_PRELOAD },
      )
      test.setTimeout(test.info().timeout + SETTLE_TIMEOUT_MS)
      firstBoot = await settledFirstBoot()
      process.stdout.write(
        `[resource-budgets] first boot: ${JSON.stringify(firstBoot)}\n`,
      )
      api = await server.adminRequest()
      screens = {
        primary: await createScreen('primary'),
        stage: await createScreen('stage'),
      }
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
    })

    test('the sidecar and its three windows stay within their budgets', async ({
      browser,
    }, testInfo) => {
      test.setTimeout(PHASE_SECONDS * 5 * 1000 + 180_000)
      const cycle = await runCycle(browser, screens, 1)
      const results = testInfo.outputPath('resource-use.json')
      writeFileSync(results, JSON.stringify({ firstBoot, ...cycle }, null, 2))
      await testInfo.attach('resource-use.json', { path: results })
      expect
        .soft(firstBoot.peakRssMb, 'first boot: sidecar peak RSS (MB)')
        .toBeLessThanOrEqual(FIRST_BOOT_PEAK_RSS_MB)
      expectWithinBudgets(cycle)
    })

    test('opening the template picker never freezes the main thread', async ({
      browser,
    }, testInfo) => {
      const response = await api.post('/api/schedules', {
        data: { title: 'Budget template picker' },
      })
      expect(response.ok()).toBe(true)
      const scheduleId: number = (await response.json()).data.id
      const context = await newAppContext(browser)
      try {
        const use = await openTemplatePicker(context, scheduleId)
        process.stdout.write(
          `[resource-budgets] template picker: ${JSON.stringify(use)}\n`,
        )
        await testInfo.attach('template-picker.json', {
          body: JSON.stringify(use, null, 2),
          contentType: 'application/json',
        })
        expect
          .soft(use.longestTaskMs, 'template picker: longest task (ms)')
          .toBeLessThanOrEqual(PICKER_BUDGET.longestTaskMs)
        expect
          .soft(use.recalcStyleMs, 'template picker: style recalculation (ms)')
          .toBeLessThanOrEqual(PICKER_BUDGET.recalcStyleMs)
        expect
          .soft(use.openMs, 'template picker: until the page is quiet (ms)')
          .toBeLessThanOrEqual(PICKER_BUDGET.openMs)
      } finally {
        await context.close()
      }
    })

    test('soak: the cycle repeated for E2E_SOAK_MINUTES keeps RSS flat', async ({
      browser,
    }, testInfo) => {
      test.skip(!SOAK_MINUTES, 'opt-in: E2E_SOAK_MINUTES=120')
      test.setTimeout((SOAK_MINUTES + 10) * 60_000)
      const end = Date.now() + SOAK_MINUTES * 60_000
      const idleRssMb: number[] = []
      for (let n = 2; Date.now() < end; n++) {
        const cycle = await runCycle(browser, screens, n)
        expectWithinBudgets(cycle)
        idleRssMb.push(cycle.phases.at(-1)!.sidecar.rssMb)
        process.stdout.write(
          `[resource-budgets] soak cycle ${n}: ${idleRssMb.at(-1)} MB\n`,
        )
      }
      await testInfo.attach('soak-rss.json', {
        body: JSON.stringify(idleRssMb),
        contentType: 'application/json',
      })
      expect(idleRssMb.length, 'at least two cycles').toBeGreaterThan(1)
      const first = median(idleRssMb.slice(0, 3))
      const last = median(idleRssMb.slice(-3))
      expect(
        last - first,
        `idle RSS per cycle (MB): ${idleRssMb}`,
      ).toBeLessThanOrEqual(SOAK_RSS_GROWTH_MB)
    })
  })
