/**
 * A service going on, with stand-ins for its gear: a song on the projector
 * and the stage display, moved to its next slide every few seconds, music
 * playing, the practice mixer connected and OBS streaming.
 */

import type { Api } from './api'
import {
  type MeasuredBrowser,
  type MeasuredWindow,
  openWindow,
} from './measured-window'
import { drawnAfter, slideMover, songWithSlides, watchSlides } from './slides'
import { startMockObs } from '../../e2e/helpers/mock-obs-websocket'

const SLIDE_EVERY_MS = 6000
const FAKE_AUDIO = new URL(
  '../../e2e/helpers/fake-audio-server.ts',
  import.meta.url,
).pathname

/** The stand-in for the desktop app's music player, started before the app. */
export async function startMusicPlayer(port: number) {
  const child = Bun.spawn(['bun', FAKE_AUDIO, String(port)], {
    stdout: 'ignore',
    stderr: 'ignore',
  })
  return () => child.kill()
}

export async function startService(
  api: Api,
  measured: MeasuredBrowser,
  control: MeasuredWindow,
  ids: Record<string, number>,
) {
  const obs = await startMockObs({
    scenes: ['Live', 'Biblie', 'Cântări'],
    streaming: true,
  })
  await api.put('/api/livestream/obs/config', {
    host: '127.0.0.1',
    port: obs.port,
    password: '',
  })
  await api.post('/api/livestream/obs/connect')
  await obsConnected(api)
  await api.post('/api/mixing/connect', { kind: 'practice' })
  await playMusic(api, control)
  const inFront = { inFront: true }
  const projector = await openWindow(
    measured,
    `/screen/${ids.primary}`,
    inFront,
  )
  const stage = await openWindow(measured, `/screen/${ids.stage}`, inFront)
  await control.page.bringToFront()
  const mover = await slideMover(api, await songWithSlides(api, 5))
  await mover.next()
  await watchSlides(projector.page)
  /** From each slide change to its drawing on the projector, ms. */
  const slidesMs: number[] = []
  const moveSlide = async () => {
    const at = Date.now()
    await mover.next()
    await Bun.sleep(2000)
    const drawn = await drawnAfter(projector.page, at)
    if (drawn !== null) slidesMs.push(drawn)
  }
  let moving = Promise.resolve()
  const timer = setInterval(() => {
    moving = moveSlide()
  }, SLIDE_EVERY_MS)
  return {
    projector,
    stage,
    slidesMs,
    stop: async () => {
      clearInterval(timer)
      await moving
      await obs.close()
    },
  }
}

async function obsConnected(api: Api) {
  for (let i = 0; i < 40; i++) {
    const status = await api.get<{ connected: boolean }>(
      '/api/livestream/obs/status',
    )
    if (status.connected) return
    await Bun.sleep(250)
  }
  throw new Error('the stand-in OBS did not connect')
}

async function playMusic(api: Api, { page }: MeasuredWindow) {
  const files = await api.get<{ id: number }[]>('/api/music/files')
  await page.evaluate((fileId) => {
    const socket = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`)
    socket.onopen = () => {
      socket.send(
        JSON.stringify({ type: 'music_play_file', payload: { fileId } }),
      )
      setTimeout(() => socket.close(), 1000)
    }
  }, files[0].id)
}
