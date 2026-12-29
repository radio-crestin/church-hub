import { startWingEmulator } from '@church-hub/mixer-osc/testing'
import type { APIRequestContext, Page, WebSocketRoute } from '@playwright/test'

import type { VideoScript } from './types'
import { json } from '../screenshot-demo'

/** Runs one of Mixing's tools, as its administrator. */
const mixing = <T>(api: APIRequestContext, tool: string, data = {}) =>
  api.post(`/api/mixing/tools/${tool}`, { data }).then(json<T>)

/** The demo mixer, with its band; nothing real is touched. */
const connectDemoMixer = (api: APIRequestContext) =>
  api.post('/api/mixing/connect', { data: { kind: 'practice' } }).then(json)

/** What a church has on its mixer. */
const CHANNELS = {
  en: ['Pastor', 'Choir', 'Piano', 'Guitar', 'Bass', 'Violin', 'Drums'],
  ro: ['Pastor', 'Cor', 'Pian', 'Chitară', 'Bas', 'Vioară', 'Tobe'],
}

/**
 * The livestream page with YouTube connected, and a start that works: the
 * demo has no channel, so nothing goes live. Returns how it goes live.
 */
async function pretendYouTube(page: Page) {
  let socket: WebSocketRoute | undefined
  await page.routeWebSocket(/\/ws(\?|$)/, (route) => {
    route.connectToServer()
    socket = route
  })
  await page.route('**/api/livestream/youtube/status', (route) =>
    route.fulfill({ json: { data: { isAuthenticated: true } } }),
  )
  await page.route('**/api/livestream/obs/stream/start', (route) =>
    route.fulfill({ json: { data: { success: true } } }),
  )
  const send = (type: string, payload: object) =>
    socket?.send(
      JSON.stringify({ type, payload: { ...payload, updatedAt: Date.now() } }),
    )
  return () => {
    const broadcastId = 'church-hub'
    send('youtube_video_status', {
      broadcastId,
      state: 'live',
      watchable: true,
    })
    send('livestream_status', {
      isLive: true,
      broadcastId,
      broadcastUrl: null,
      title: 'Duminică dimineața',
      startedAt: Date.now(),
    })
    send('stream_start_progress', { step: 'completed', progress: 100 })
  }
}

/**
 * v0.1.121's video, with the best of v0.1.120, which no church got. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words. The Romanian lines are Codex's
 * (the release-notes skill).
 */
export const videoScript: VideoScript = {
  version: '0.1.121',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'simple-mixer',
      highlight: 0,
      isPoster: true,
      say: {
        en: 'Mixer is simpler now. It opens on the faders. Press a channel to see its sound, and find the rest in four tabs.',
        ro: 'Mixer e mai simplu acum. Vezi direct faderele. Apasă pe un canal ca să vezi reglajele de sunet. Restul îl găsești în patru file.',
      },
      film: async ({ page, api, hand, start }) => {
        await connectDemoMixer(api)
        await page.goto('/mixing')
        await page.getByTestId('mixing-strip-ch/03').waitFor()
        await hand.rest(1200)
        start()
        await hand.click(page.getByTestId('mixing-tab-recordings'))
        await hand.rest(900)
        await hand.click(page.getByTestId('mixing-tab-rooms'))
        await hand.rest(900)
        await hand.click(page.getByTestId('mixing-tab-mixer'))
        await hand.rest(700)
        await hand.click(page.getByTestId('mixing-strip-ch/03-select'))
        await page.getByTestId('mixing-pane-detail').waitFor()
        await hand.rest(3000)
      },
    },
    {
      id: 'wing',
      highlight: 1,
      say: {
        en: 'Church Hub now works with the Behringer WING too. Add it once, then mix from any phone or computer.',
        ro: 'Church Hub merge acum și cu Behringer WING. Adaugi consola o singură dată, apoi mixezi de pe orice telefon sau calculator.',
      },
      film: async ({ page, api, hand, start, language }) => {
        await json(await api.post('/api/mixing/disconnect'))
        const wing = await startWingEmulator({ name: 'WING' })
        const channels = CHANNELS[language]
        channels.forEach((name, i) => {
          wing.move(`ch/${i + 1}/name`, name)
          wing.move(`ch/${i + 1}/fdr`, -4 - ((i * 5) % 12))
          wing.levels.set(i + 1, -14 - ((i * 7) % 16))
        })
        try {
          await page.goto('/settings/mixing/devices')
          const add = page.getByTestId('mixers-add')
          await add.waitFor()
          await hand.rest(1000)
          start()
          await hand.click(add)
          await hand.click(page.getByTestId('add-mixer-by-address'))
          const window = page.getByTestId('add-mixer-window')
          await hand.click(window.locator('input').first())
          await hand.type(`127.0.0.1:${wing.port}`)
          await hand.click(window.getByTestId('add-mixer-address-submit'))
          await window.waitFor({ state: 'hidden' })
          await hand.rest(600)
          await hand.click(page.getByTestId('sidebar-link-mixing'))
          await page.getByTestId('mixing-strip-ch/01').waitFor()
          await hand.rest(3500)
        } finally {
          await json(await api.post('/api/mixing/disconnect'))
          await wing.close()
        }
      },
    },
    {
      id: 'automations',
      highlight: 2,
      say: {
        en: 'A new page, Automations, shows everything Church Hub does by itself. Turn each one on or off, or make your own.',
        ro: 'Pe noua pagină Automatizări vezi tot ce face Church Hub automat. Poți activa sau dezactiva fiecare automatizare ori poți crea altele.',
      },
      film: async ({ page, api, hand, start }) => {
        await connectDemoMixer(api)
        await page.goto('/automations')
        const list = page.getByTestId('automations')
        await list.waitFor()
        await hand.rest(1200)
        start()
        const first = list.getByRole('switch').first()
        await hand.click(first)
        await hand.rest(500)
        await hand.click(first)
        await hand.rest(400)
        await hand.click(page.getByTestId('automation-new'))
        await hand.click(page.getByTestId('automation-when-scene'))
        await hand.click(page.getByTestId('automation-scene-Predică'))
        await hand.click(page.getByTestId('automation-do-mixer'))
        await hand.click(page.getByTestId('automation-mute-channel:13-mute'))
        await hand.rest(700)
        await hand.click(page.getByTestId('automation-save-on'))
        await hand.rest(1500)
      },
    },
    {
      id: 'virtual-mixer',
      highlight: 3,
      say: {
        en: 'No mixing console? Church Hub can now mix the microphones of this computer, each with its own volume.',
        ro: 'Nu ai consolă? Acum poți mixa în Church Hub microfoanele calculatorului și poți regla volumul fiecăruia în parte.',
      },
      film: async ({ page, api, hand, start }) => {
        await json(await api.post('/api/mixing/disconnect'))
        await mixing(api, 'mixer_inputs', { refresh: true })
        await page.goto('/mixing')
        const open = page.getByTestId('new-virtual-mixer-open')
        await open.waitFor()
        await hand.rest(1000)
        start()
        await hand.click(open)
        const window = page.getByTestId('new-virtual-mixer')
        for (const input of ['pulpit', 'choir']) {
          await hand.click(
            window
              .getByTestId(`virtual-input-test:${input}`)
              .getByRole('checkbox'),
          )
        }
        await hand.rest(500)
        await hand.click(window.getByTestId('new-virtual-mixer-create'))
        await window.waitFor({ state: 'hidden' })
        await hand.rest(4000)
      },
    },
    {
      id: 'livestream',
      highlight: 4,
      say: {
        en: 'The livestream page has one big button to start and stop, and a message with the day, the date and the link, ready to copy.',
        ro: 'Pe pagina Transmisiune live ai un buton mare pentru pornire și oprire, iar mesajul cu ziua, data și linkul e gata de copiat.',
      },
      film: async ({ page, hand, start }) => {
        const goLive = await pretendYouTube(page)
        await page.goto('/livestream')
        const button = page.getByTestId('stream-button')
        await button.waitFor()
        await hand.rest(1000)
        start()
        await hand.click(button)
        await hand.rest(1300)
        goLive()
        await hand.rest(1200)
        await hand.click(page.getByTestId('share-message-copy'))
        await hand.rest(2500)
      },
    },
    {
      id: 'kept-pages',
      highlight: 5,
      say: {
        en: 'Go to another page and come back. It opens at once, just as you left it.',
        ro: 'Treci pe altă pagină și apoi revino. Pagina se deschide imediat, exact cum ai lăsat-o.',
      },
      film: async ({ page, hand, start }) => {
        await page.goto('/songs')
        const search = page.locator('main input[type="text"]').first()
        await search.waitFor()
        await hand.rest(1000)
        start()
        await hand.click(search)
        await hand.type('mare')
        await hand.rest(900)
        await hand.click(page.getByTestId('sidebar-link-bible'))
        await hand.rest(1100)
        await hand.click(page.getByTestId('sidebar-link-songs'))
        await hand.rest(1800)
      },
    },
  ],
}
