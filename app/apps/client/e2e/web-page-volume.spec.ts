import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, type Frame, type Page, test } from '@playwright/test'

/**
 * How loud a web page on the screens plays: the desktop app's script in every
 * frame of it (app/tauri/src/web_page/page_volume.js), here in the browsers its
 * web views are made of: Chromium (Windows) and WebKit (Mac, Linux).
 */

const SCRIPT = readFileSync(
  join(
    fileURLToPath(new URL('../../../tauri', import.meta.url)),
    'src/web_page/page_volume.js',
  ),
  'utf8',
)

/** Looks past the script, at what the browser itself was told. */
const SPY = `
  const real = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume')
  window.realVolume = (it) => real.get.call(it)
  window.systemSets = (it, volume) => real.set.call(it, volume)
  window.waysOut = []
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (to, ...how) {
    if (to instanceof AudioDestinationNode) window.waysOut.push(this)
    return connect.call(this, to, ...how)
  }
`

declare global {
  interface Window {
    realVolume: (it: HTMLMediaElement) => number
    systemSets: (it: HTMLMediaElement, volume: number) => void
    waysOut: AudioNode[]
    playing: HTMLMediaElement[]
    __churchHubVolume: (share: number) => void
  }
}

const SITE = 'https://site.test/'
const OTHER = 'https://other.test/'
const PLAYER = '<video id="player"></video>'

test.skip(
  ({ browserName }) => browserName === 'webkit' && process.platform === 'win32',
  'Playwright’s WebKit for Windows is built without Web Audio, which the script turns down. Church Hub never runs on it there: its web view is Chromium’s, and web-page-native.api.spec.ts checks the real one.',
)

async function open(page: Page, body = PLAYER) {
  await page.addInitScript(`{${SPY}};${SCRIPT}`)
  const html = (content: string) => ({
    contentType: 'text/html',
    body: `<!doctype html><body>${content}`,
  })
  await page.route(`${SITE}**`, (route) => route.fulfill(html(body)))
  await page.route(`${OTHER}**`, (route) => route.fulfill(html(PLAYER)))
  await page.goto(SITE)
}

/** What the operator's slider does. */
const turn = (page: Page, share: number) =>
  page.evaluate((to) => window.__churchHubVolume(to), share)

/** A player's volume: as the page reads it, and as it is really played. */
const player = (frame: Page | Frame) =>
  frame.locator('#player').evaluate((it: HTMLVideoElement) => ({
    page: Number(it.volume.toFixed(3)),
    real: Number(window.realVolume(it).toFixed(3)),
  }))

test('a page plays at the operator’s share of its own volume, and never knows', async ({
  page,
}) => {
  await open(page)
  const set = (to: number) =>
    page.locator('#player').evaluate((it: HTMLVideoElement, volume) => {
      it.volume = volume
    }, to)
  expect(await player(page)).toEqual({ page: 1, real: 1 })
  await turn(page, 0.5)
  expect(await player(page)).toEqual({ page: 1, real: 0.5 })
  // The page's own control works on, below what the operator chose.
  await set(0.4)
  expect(await player(page)).toEqual({ page: 0.4, real: 0.2 })
  await turn(page, 0)
  expect(await player(page)).toEqual({ page: 0.4, real: 0 })
  await turn(page, 1)
  expect(await player(page)).toEqual({ page: 0.4, real: 0.4 })
  // What is no volume is refused, as in any browser.
  await expect(set(2)).rejects.toThrow()
  expect(await player(page)).toEqual({ page: 0.4, real: 0.4 })
})

test('a sound that starts later, in the page or out of it, is turned down too', async ({
  page,
}) => {
  await open(page, '')
  await turn(page, 0.3)
  const real = await page.evaluate(async () => {
    const outside = new Audio()
    outside.play().catch(() => {})
    const inside = document.createElement('video')
    inside.src = 'data:video/mp4,'
    const started = new Promise((resolve) => {
      inside.addEventListener('loadstart', resolve)
    })
    document.body.append(inside)
    await started
    return [outside, inside].map((it) => window.realVolume(it))
  })
  expect(real[0]).toBeCloseTo(0.3)
  expect(real[1]).toBeCloseTo(0.3)
})

test('what a page makes with Web Audio is turned down, once', async ({
  page,
}) => {
  await open(page)
  await turn(page, 0.5)
  const heard = await page.evaluate(() => {
    const audio = new AudioContext()
    const note = audio.createOscillator()
    const chained = note.connect(audio.destination) === audio.destination
    // A player it plays through Web Audio is turned down there alone.
    const video = document.querySelector('video') as HTMLVideoElement
    audio.createMediaElementSource(video).connect(audio.destination)
    // What it only works out, to play later, stays as it is.
    const later = new OfflineAudioContext(1, 128, 44_100)
    const source = later.createOscillator()
    source.connect(later.destination)
    const isAsItWas = window.waysOut.at(-1) === source
    note.disconnect(audio.destination)
    const gains = window.waysOut.filter((it) => it instanceof GainNode)
    return {
      chained,
      isAsItWas,
      player: window.realVolume(video),
      gains: gains.map((it) => it.gain.value),
    }
  })
  expect(heard).toEqual({
    chained: true,
    isAsItWas: true,
    player: 1,
    gains: [0.5],
  })
  await turn(page, 0.2)
  const [now] = await page.evaluate(() =>
    window.waysOut
      .filter((it) => it instanceof GainNode)
      .map((it) => it.gain.value),
  )
  expect(now).toBeCloseTo(0.2)
})

test('a player from another site follows, whenever its frame comes', async ({
  page,
}) => {
  await open(page, `<iframe src="${OTHER}first"></iframe>`)
  const frameAt = async (path: string) => {
    await expect
      .poll(() => page.frames().map((frame) => frame.url()))
      .toContain(`${OTHER}${path}`)
    return page.frame({ url: `${OTHER}${path}` }) as Frame
  }
  const first = await frameAt('first')
  await turn(page, 0.5)
  await expect.poll(() => player(first)).toEqual({ page: 1, real: 0.5 })

  await page.evaluate((src) => {
    const frame = document.createElement('iframe')
    frame.src = src
    document.body.append(frame)
  }, `${OTHER}later`)
  const later = await frameAt('later')
  await expect.poll(() => player(later)).toEqual({ page: 1, real: 0.5 })

  // It can't turn up what it is in.
  await first.evaluate(() =>
    window.parent.postMessage({ __churchHubVolume: 1 }, '*'),
  )
  await turn(page, 0.4)
  await expect.poll(() => player(first)).toEqual({ page: 1, real: 0.4 })
  await expect.poll(() => player(later)).toEqual({ page: 1, real: 0.4 })
})

test('a sound that starts by itself is turned down wherever the page keeps it', async ({
  page,
}) => {
  await open(page, '')
  await turn(page, 0.3)
  const real = () =>
    page.evaluate(() =>
      window.playing.map((it) => Number(window.realVolume(it).toFixed(3))),
    )
  await page.evaluate(async () => {
    // Silence, a second of it: what counts is that it plays.
    const wav = new Uint8Array(8044).fill(128)
    const words = [
      0x46464952, 8036, 0x45564157, 0x20746d66, 16, 0x10001, 8000, 8000,
      0x80001, 0x61746164, 8000,
    ]
    wav.set(new Uint8Array(new Uint32Array(words).buffer))
    const src = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
    const autoplaying = () =>
      Object.assign(document.createElement('audio'), { loop: true, src })
    // Within a component of the page's, and out of the page altogether.
    const host = document.body.appendChild(document.createElement('div'))
    const inComponent = autoplaying()
    host.attachShadow({ mode: 'open' }).append(inComponent)
    window.playing = [inComponent, autoplaying()]
    await Promise.all(
      window.playing.map(
        (it) =>
          new Promise((resolve) => {
            it.addEventListener('playing', resolve, { once: true })
            it.autoplay = true
          }),
      ),
    )
  })
  expect(await real()).toEqual([0.3, 0.3])
  await turn(page, 0.1)
  expect(await real()).toEqual([0.1, 0.1])
})

test('the volume Linux remembers from the last page is never this one’s', async ({
  page,
}) => {
  await open(page)
  // As its sound system does to every sound that starts.
  const start = () =>
    page
      .locator('#player')
      .evaluate((it: HTMLVideoElement) => window.systemSets(it, 0.1))
  await turn(page, 1)
  await start()
  await expect.poll(() => player(page)).toEqual({ page: 1, real: 1 })
  await turn(page, 0.5)
  await start()
  await expect.poll(() => player(page)).toEqual({ page: 1, real: 0.5 })
})
