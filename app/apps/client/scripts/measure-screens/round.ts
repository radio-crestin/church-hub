/**
 * Opens every screen of the installed app on the church seed-church.ts made,
 * and measures each: opening, idle, scrolling, typing and what it leaves in
 * memory. One JSON line per screen.
 *
 *   bun scripts/measure-screens/round.ts <work dir> <port> <out file>
 *     [--only <text>] [--shard 1/4] [--no-reopens] [--service]
 *     [--after <path>]
 *
 * With --after, once that screen has been open (as a program has on any
 * Sunday). With --service, while a service goes on (service.ts), and the projector's
 * and stage's windows too.
 */
import {
  appendFileSync,
  cpSync,
  linkSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { loadavg } from 'node:os'
import { join } from 'node:path'

import { Api } from './api'
import { startInstalledApp } from './installed-app'
import { measureIdle, measureScreen, round, type Setup } from './measure-screen'
import { launchMeasuredBrowser, openWindow } from './measured-window'
import { openScreen } from './page-scripts'
import { SCREENS } from './screens'
import { startMusicPlayer, startService } from './service'

/** The sidebar's pages are prepared once the window has been idle a while. */
const WARM_UP_MS = 12_000

/** The church's data for this run, its media linked, its database its own. */
export function copyChurch(workDir: string, runDir: string) {
  rmSync(runDir, { recursive: true, force: true })
  mkdirSync(join(runDir, 'media/backgrounds'), { recursive: true })
  const from = join(workDir, 'church')
  for (const name of readdirSync(from))
    if (name !== 'media' && !name.endsWith('.log'))
      cpSync(join(from, name), join(runDir, name), { recursive: true })
  for (const file of readdirSync(join(from, 'media/backgrounds')))
    linkSync(
      join(from, 'media/backgrounds', file),
      join(runDir, 'media/backgrounds', file),
    )
}

/** Fills `{song}`, `{program}`… with what this church has. */
export async function churchIds(api: Api): Promise<Record<string, number>> {
  const { songs } = await api.get<{ songs: { id: number }[] }>(
    '/api/songs?limit=5',
  )
  const programs = await api.get<{ id: number }[]>('/api/schedules')
  const program = await api.get<{ items: { id: number; itemType: string }[] }>(
    `/api/schedules/${programs[0].id}`,
  )
  const screens = await api.get<{ id: number; type: string }[]>('/api/screens')
  const webhooks = await api.get<{ id: number }[]>('/api/webhooks')
  const screen = (type: string) =>
    screens.find((s) => s.type === type)?.id as number
  return {
    song: songs[2].id,
    program: programs[0].id,
    slide: program.items.find((i) => i.itemType === 'slide')?.id ?? 0,
    primary: screen('primary'),
    stage: screen('stage'),
    livestream: screen('livestream'),
    webhook: webhooks[0].id,
  }
}

export const fill = (path: string, ids: Record<string, number>) =>
  path.replace(/\{(\w+)\}/g, (_, name) => String(ids[name]))

if (import.meta.main) {
  const [workDir, port, out, ...flags] = process.argv.slice(2)
  if (!workDir || !port || !out)
    throw new Error('usage: round.ts <work dir> <port> <out file>')
  const flag = (name: string) => {
    const at = flags.indexOf(name)
    return at < 0 ? undefined : flags[at + 1]
  }
  const only = flag('--only')?.split(',')
  const after = flag('--after')
  const [shard, shards] = (flag('--shard') ?? '1/1').split('/').map(Number)
  const screens = SCREENS.filter(
    (s) => !only || only.some((id) => s.id === id || s.id.startsWith(`${id}/`)),
  ).filter((_, i) => i % shards === shard - 1)

  const runDir = join(workDir, `run-${port}`)
  copyChurch(workDir, runDir)
  const inService = flags.includes('--service')
  /** A round has up to five parts, on ports in a row: the players' come after. */
  const musicPort = Number(port) + 5
  const stopMusicPlayer = inService && (await startMusicPlayer(musicPort))
  const app = await startInstalledApp({
    installRoot: join(workDir, 'install'),
    dataDir: runDir,
    port: Number(port),
    env: { CHURCH_HUB_AUDIO_SERVER_PORT: String(musicPort) },
  })
  const api = new Api(app.url)
  await api.signIn()
  const ids = await churchIds(api)
  const measured = await launchMeasuredBrowser(api)
  try {
    const window = await openWindow(measured, '/')
    await Bun.sleep(WARM_UP_MS)
    if (after)
      await window.page.evaluate(openScreen, {
        path: fill(after, ids),
        ready: null,
        quietMs: 500,
        capMs: 15_000,
      })
    const setup: Setup = { app, measured, window }
    writeFileSync(out, '')
    const service =
      inService && (await startService(api, measured, window, ids))
    const displays = service
      ? { projector: service.projector, stage: service.stage }
      : {}
    if (shard === 1)
      for (const [name, display] of Object.entries(displays)) {
        const idle = await measureIdle({ ...setup, window: display }, 12_000)
        appendFileSync(
          out,
          `${JSON.stringify({ window: name, idle, load: round(loadavg()[0]) })}\n`,
        )
      }
    for (const screen of screens) {
      const load = round(loadavg()[0])
      const from = Date.now()
      const result = await measureScreen(
        setup,
        screen,
        fill(screen.path, ids),
        {
          reopens: !flags.includes('--no-reopens'),
        },
      ).catch((error: Error) => ({
        screen: screen.id,
        failed: error.message.slice(0, 500),
      }))
      appendFileSync(out, `${JSON.stringify({ ...result, load })}\n`)
      process.stdout.write(
        `${screen.id}: ${'failed' in result ? result.failed : `${result.again.contentMs} ms, idle ${result.idle.mainPercent} %`} (${((Date.now() - from) / 1000).toFixed(0)} s)\n`,
      )
    }
    if (service) {
      await service.stop()
      appendFileSync(out, `${JSON.stringify({ slidesMs: service.slidesMs })}\n`)
    }
  } finally {
    await measured.browser.close()
    await app.stop()
    if (stopMusicPlayer) stopMusicPlayer()
    rmSync(runDir, { recursive: true, force: true })
  }
}
