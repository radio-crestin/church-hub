/**
 * T-498: opens the Windows build on GitHub's machine before it is bundled, and
 * writes what it saw in tauri/try-results, which the bundle carries. Never on
 * main: this branch only makes the release's Windows test copy.
 */
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { type Browser, chromium } from '@playwright/test'

const PORT = 4598
const DEBUG_PORT = 9333
const tauri = resolve(import.meta.dir, '../../tauri')
const out = join(tauri, 'try-results')
mkdirSync(out, { recursive: true })
const report = join(out, 'report.txt')
const say = (text: string) => {
  // biome-ignore lint/suspicious/noConsole: script output
  console.log(`[try] ${text}`)
  appendFileSync(report, `${text}\n`)
}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const until = async <T>(what: string, ask: () => Promise<T | null | undefined | false>, ms = 60_000): Promise<T> => {
  const end = Date.now() + ms
  let last = ''
  while (Date.now() < end) {
    try {
      const got = await ask()
      if (got) return got
    } catch (error) {
      last = String(error)
    }
    await wait(500)
  }
  throw new Error(`waited ${ms} ms for ${what} ${last}`)
}
const ps = (...args: (string | number)[]) =>
  execFileSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(import.meta.dir, 'desktop.ps1'), ...args.map(String)],
    { encoding: 'utf8', timeout: 120_000 },
  ).trim()
const shot = (name: string) => say(`  picture ${name}: ${ps('-Do', 'shot', '-A', join(out, `${name}.png`))}`)
const traces = (name: string) => {
  const text = ps('-Do', 'traces')
  writeFileSync(join(out, `traces-${name}.txt`), text)
  say(`  traces ${name}:\n${text.replace(/^/gm, '    ')}`)
  return text
}
const windows = () =>
  ps('-Do', 'windows')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [handle, pid, place, level, ...title] = line.split('|')
      return { handle, pid: Number(pid), place, level, title: title.join('|') }
    })
const failed: string[] = []
const step = async (name: string, work: () => Promise<unknown>) => {
  try {
    const result = await work()
    say(`OK   ${name}${result ? `: ${result}` : ''}`)
  } catch (error) {
    failed.push(name)
    say(`FAIL ${name}: ${error}`)
    try {
      shot(`failed-${failed.length}`)
    } catch {}
  }
}

let cookie = ''
const api = async (path: string, data?: unknown, port = PORT) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie && port === PORT ? { cookie } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(20_000),
  })
  const set = res.headers.getSetCookie()
  if (set.length && port === PORT) cookie = set.map((c) => c.split(';')[0]).join('; ')
  const text = await res.text()
  if (!res.ok) throw new Error(`${path} answered ${res.status}: ${text.slice(0, 200)}`)
  return (JSON.parse(text) as { data: any }).data ?? JSON.parse(text)
}

// The church's version, installed and open beside the copy, as on its PC.
const installed = join(process.env.LOCALAPPDATA as string, 'Church Hub')
const installedExe = join(installed, 'church-hub.exe')
let liveServer = ''
const liveState = () => {
  const text = execFileSync('powershell', ['-NoProfile', '-Command',
    "Get-Process church-hub-sidecar,church-hub | Where-Object Path -like '*Local\\Church Hub\\*' | Sort-Object Id | ForEach-Object { \"$($_.Id) $($_.Path)\" }"], { encoding: 'utf8' })
  return text.trim()
}
await step('v0.1.130 installed and open', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'live-'))
  const setup = join(dir, 'setup.exe')
  const res = await fetch('https://github.com/radio-crestin/church-hub/releases/download/v0.1.130/church-hub-windows-x64-v-0.1.130.exe')
  if (!res.ok) throw new Error(`download: ${res.status}`)
  await Bun.write(setup, res)
  execFileSync(setup, ['/S'], { timeout: 180_000 })
  if (!existsSync(installedExe)) throw new Error(`not installed in ${installed}`)
  spawn(installedExe, [], { detached: true, stdio: 'ignore' }).unref()
  await until('port 3000', async () => (await fetch('http://127.0.0.1:3000/ping')).ok, 120_000)
  await wait(8000)
  liveServer = liveState()
  return `\n${liveServer}`
})
await step('before the copy', async () => {
  shot('01-before')
  say(`  windows: ${JSON.stringify(windows())}`)
  traces('before')
})

const exeDir = join(tauri, 'target', 'x86_64-pc-windows-msvc', 'release')
const exe = join(exeDir, 'church-hub.exe')
const data = mkdtempSync(join(tmpdir(), 'church-hub-try-data-'))
writeFileSync(
  join(exeDir, 'review-build.json'),
  JSON.stringify({ port: PORT, dataDir: data, identifier: 'com.church-hub.review.t498', title: 'Church Hub T-498 try', clientDist: join(exeDir, 'client-dist') }),
)
let app: ReturnType<typeof spawn> | undefined
let ended: number | null | undefined
let browser: Browser | undefined
const own = () => windows().filter((w) => w.pid === app?.pid)
const mainWindow = () => {
  const found = own().find((w) => w.title.includes('T-498'))
  if (!found) throw new Error(`no main window among ${JSON.stringify(own())}`)
  return found
}
const pages = () => (browser?.contexts() ?? []).flatMap((c) => c.pages())
const screenPage = () => pages().find((p) => p.url().includes('/screen/'))

await step('the copy opens', async () => {
  app = spawn(exe, [], {
    cwd: exeDir,
    stdio: 'ignore',
    env: { ...process.env, CHURCH_HUB_SECRET_STORE: 'file', CHURCH_HUB_SONG_UPDATES_AT_START: 'false', CHURCH_HUB_TRY_DEBUG_PORT: String(DEBUG_PORT), GITHUB_TOKEN: '' },
  })
  app.on('exit', (code) => {
    ended = code
  })
  await until('its server', async () => (await fetch(`http://127.0.0.1:${PORT}/ping`)).ok, 120_000)
  const window = await until('its window', async () => mainWindow())
  await wait(8000)
  return JSON.stringify(window)
})
await step('what it did by itself', async () => {
  shot('02-opened')
  say(`  windows: ${JSON.stringify(own())}`)
  traces('open')
})
await step('looking inside its windows', async () => {
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`, { timeout: 30_000 })
  return pages().map((p) => p.url()).join(' , ')
})
let songId = 0
await step('signed in, a song made', async () => {
  const users = (await until('its database', () => api('/api/auth/local-users'), 180_000)) as { id: number; isSuperAdmin: boolean }[]
  await api('/api/auth/login', { userId: users.find((u) => u.isSuperAdmin)?.id })
  await api('/api/settings/app_settings', { key: 'onboarding_pending', value: 'false' })
  const song = await api('/api/songs', {
    title: 'Windows try',
    slides: [1, 2, 3].map((n) => ({ content: `<p>Slide number ${n}</p>`, sortOrder: n - 1 })),
  })
  songId = song.id
  return `song ${songId}`
})
await step('a slide on the projector window', async () => {
  const screens = (await api('/api/screens')) as { id: number; name: string; isActive: boolean }[]
  say(`  screens: ${JSON.stringify(screens.map(({ id, name, isActive }) => ({ id, name, isActive })))}`)
  await api('/api/presentation/temporary-song', { songId, slideIndex: 0 })
  const page = await until('the projector page', async () => screenPage())
  await until('the words on it', async () => (await page.locator('body').innerText()).includes('Slide number 1'), 30_000)
  await wait(1500)
  shot('03-slide')
  await page.screenshot({ path: join(out, '03-slide-inside.png'), timeout: 20_000 }).catch((e) => say(`  inside: ${e}`))
  return JSON.stringify(own())
})
await step('the projector window made full screen and back', async () => {
  const [screen] = (await api('/api/screens')) as any[]
  const full = await api(`/api/screens/${screen.id}`)
  await api('/api/screens', { ...full, isFullscreen: true })
  await wait(4000)
  shot('04-slide-full')
  say(`  windows: ${JSON.stringify(own())}`)
  await api('/api/screens', { ...full, isFullscreen: false })
  await wait(3000)
  return JSON.stringify(own())
})
await step('windows made smaller go on drawing', async () => {
  const main = mainWindow()
  ps('-Do', 'move', '-A', main.handle, '-X', 20, '-Y', 20, '-W', 620, '-H', 520)
  const projector = own().find((w) => w.handle !== main.handle)
  if (projector) ps('-Do', 'move', '-A', projector.handle, '-X', 660, '-Y', 60, '-W', 340, '-H', 260)
  await wait(2000)
  await api('/api/presentation/temporary-song', { songId, slideIndex: 1 })
  await wait(2000)
  shot('05-smaller')
  const text = await screenPage()?.locator('body').innerText()
  if (!text?.includes('Slide number 2')) throw new Error(`projector says ${text}`)
  return JSON.stringify(own())
})
await step('a key pressed in another program', async () => {
  await api('/api/settings/app_settings', {
    key: 'global_keyboard_shortcuts',
    value: JSON.stringify({
      actions: { startLive: { shortcuts: [], enabled: true }, stopLive: { shortcuts: [], enabled: true }, showSlide: { shortcuts: [], enabled: true }, nextSlide: { shortcuts: ['F9'], enabled: true }, prevSlide: { shortcuts: [], enabled: true } },
      version: 1,
    }),
  })
  await pages().find((p) => !p.url().includes('/screen/'))?.reload().catch(() => {})
  await wait(6000)
  const notepad = spawn('notepad.exe', [], { stdio: 'ignore' })
  try {
    const other = await until('Notepad', async () => windows().find((w) => /notepad/i.test(w.title)))
    const front = ps('-Do', 'front', '-A', other.handle)
    const before = await api('/api/presentation/state')
    say(`  ${ps('-Do', 'key', '-X', 0x78)} (Notepad is ${other.handle}; in front: ${front})`)
    const after = await until('the next slide', async () => {
      const now = await api('/api/presentation/state')
      return now.temporaryContent?.data?.currentSlideIndex !== before.temporaryContent?.data?.currentSlideIndex && now
    }, 10_000)
    shot('06-key')
    return `slide ${before.temporaryContent?.data?.currentSlideIndex} -> ${after.temporaryContent?.data?.currentSlideIndex}`
  } finally {
    notepad.kill()
  }
})
await step('a web page on the projector', async () => {
  await until('the link for web pages', async () => (await api('/api/web-pages')).isAvailable)
  const opened = await api('/api/web-pages/open', { address: 'https://example.com' })
  await until('the page', async () => {
    const list = (await api('/api/web-pages')).pages as { id: string; status: string }[]
    return list.find((p) => p.id === opened.id)?.status === 'ready'
  })
  await api(`/api/web-pages/${opened.id}/show`, {})
  await wait(5000)
  shot('07-web-page')
  const list = (await api('/api/web-pages')).pages
  await api(`/api/web-pages/${opened.id}/close`, {})
  await wait(1500)
  shot('08-web-page-closed')
  return JSON.stringify(list).slice(0, 400)
})
await step('sound', async () => {
  const devices = execFileSync('powershell', ['-NoProfile', '-Command', "(Get-CimInstance Win32_SoundDevice | ForEach-Object Name) -join ', '"], { encoding: 'utf8' }).trim()
  return devices ? `outputs: ${devices}` : 'this machine has no sound output: not tried'
})
await step('it closes', async () => {
  await browser?.close().catch(() => {})
  ps('-Do', 'close', '-A', mainWindow().handle)
  await until('its end', async () => ended !== undefined, 40_000)
  const left = execFileSync('powershell', ['-NoProfile', '-Command', `Get-Process | Where-Object { $_.Path -like '${exeDir}*' } | ForEach-Object ProcessName`], { encoding: 'utf8' }).trim()
  if (left) throw new Error(`still running: ${left}`)
  return `exit code ${ended}, nothing of it still runs`
})
await step('v0.1.130 beside it, untouched', async () => {
  if (!(await fetch('http://127.0.0.1:3000/ping')).ok) throw new Error('no answer on 3000')
  const now = liveState()
  if (now !== liveServer) throw new Error(`was\n${liveServer}\nis\n${now}`)
  shot('09-after')
  traces('after')
  return 'same processes, still answers on 3000'
})
for (const name of ['logs']) {
  const dir = join(data, name)
  if (existsSync(dir)) execFileSync('powershell', ['-NoProfile', '-Command', `Copy-Item -Recurse '${dir}' '${join(out, 'logs')}'`])
}
app?.kill()
execFileSync('powershell', ['-NoProfile', '-Command', "Get-Process | Where-Object ProcessName -match '^church-hub' | Stop-Process -Force"])
await Bun.file(join(exeDir, 'review-build.json')).delete()
say(failed.length ? `FAILED: ${failed.join('; ')}` : 'ALL OK')
process.exit(0)
