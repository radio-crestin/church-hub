import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  countdownConfig,
  forgetCountdownSetting,
  leaveSeconds,
  turnCountdown,
} from './helpers/countdown'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { FakeWebPageApp, SHELL_TOKEN } from './helpers/fake-web-page-app'
import { answerOf } from './helpers/heavy-work/answer-of'
import { liveSnapshot } from './helpers/live-routes'
import { mintDevice } from './helpers/mint-device'
import { createUser, loginToken } from './helpers/mixing-user'
import { rawRequest } from './helpers/raw-request'
import { SyncService } from './helpers/sync-service'
import type { PresentationState } from '../../server/src/service/presentation/types'
import type { WebPage } from '../../server/src/service/web-pages/types'

/**
 * A web page on the screens: opened by its address for the operator alone,
 * shown only when a person asks, taken off at once by anything else, used
 * from the preview by who may present, and never this computer's own pages.
 */

type ClientPage = WebPage & { isWaiting: boolean }

/**
 * `.test` never leads anywhere; the test servers take it for a site that
 * answers, and the names in the server's addressesOf.ts for this computer.
 */
const CAMP = 'camp.test/2027'
const DEAD = 'dead.test'
const SLOW = 'slow.test'
const CAMP_ITEM = {
  media: {
    itemType: 'web_page',
    itemConfig: { url: `https://${CAMP}`, title: 'Summer camp' },
  },
}
const note = (text: string) => ({
  slideType: 'announcement',
  slideContent: `<p>${text}</p>`,
})
const TAURI_DIR = fileURLToPath(new URL('../../../tauri', import.meta.url))

test.describe
  .serial('Web pages on the screens', () => {
    const app = new FakeWebPageApp()
    let api: APIRequestContext
    let songId: number

    const post = async <T>(path: string, data: object = {}) =>
      answerOf<T>(await api.post(path, { data }))
    const screens = async () =>
      answerOf<PresentationState>(await api.get('/api/presentation/state'))
    const open = (address: string) =>
      post<ClientPage>('/api/web-pages/open', { address })
    const openPages = async () =>
      (await answerOf<{ pages: ClientPage[] }>(await api.get('/api/web-pages')))
        .pages
    const read = async (id: string) =>
      (await openPages()).find((page) => page.id === id)
    const showSong = () =>
      post('/api/presentation/temporary-song', { songId, slideIndex: 0 })
    const waitUntilReady = (id: string) =>
      expect.poll(async () => (await read(id))?.status).toBe('ready')
    const pageOnScreens = async () => {
      const { temporaryContent, isHidden } = await screens()
      return !isHidden && temporaryContent?.type === 'web_page'
        ? temporaryContent.data.pageId
        : null
    }

    test.beforeAll(async ({ playwright }, { project }) => {
      api = await playwright.request.newContext({
        baseURL: project.use.baseURL,
        storageState: project.use.storageState,
      })
      const slides = [{ content: '<p>Verse</p>', sortOrder: 0 }]
      const song = { title: 'E2E Web Page Song', slides }
      songId = (await post<{ id: number }>('/api/songs', song)).id
    })

    test.beforeEach(async ({ baseURL }) => {
      app.commands.length = 0
      app.loadsAtOnce = true
      await app.link(baseURL as string)
      await showSong()
    })

    test.afterEach(async () => {
      app.unlink()
      await post('/api/presentation/clear-temporary')
    })

    test.afterAll(async () => {
      await api.delete(`/api/songs/${songId}`)
      await api.dispose()
    })

    test('it opens for the operator alone, silent, until they show it', async ({
      baseURL,
    }) => {
      const page = await open(CAMP)
      expect(page).toMatchObject({ url: 'https://camp.test/2027' })
      await waitUntilReady(page.id)
      expect(await read(page.id)).toMatchObject({ title: 'Summer camp' })
      expect((await screens()).temporaryContent?.type).toBe('song')
      expect(app.isHeard(page.id)).toBe(false)

      // A screen on the network, with no one signed in, can't look at it.
      const picture = `/api/web-pages/${page.id}/stream.mjpg`
      const stranger = await rawRequest(baseURL as string, picture)
      expect(stranger.status).toBe(403)

      await post(`/api/web-pages/${page.id}/show`)
      expect(await pageOnScreens()).toBe(page.id)
      await expect.poll(() => app.isHeard(page.id)).toBe(true)
    })

    test('its volume is kept apart from its sound, which alone says whether it is heard', async () => {
      const { id } = await open(CAMP)
      await waitUntilReady(id)
      const act = (action: string, data: object) =>
        post<ClientPage>(`/api/web-pages/${id}/${action}`, data)
      expect(await read(id)).toMatchObject({ volume: 100, muted: false })

      // Set before it is shown: silent all the same, and right from the start.
      expect(await act('volume', { percent: 40 })).toMatchObject({ volume: 40 })
      await app.waitFor(id, { type: 'volume', percent: 40 })
      expect(app.isHeard(id)).toBe(false)
      await act('show', {})
      await expect.poll(() => app.isHeard(id)).toBe(true)

      // Off and on again, and off the screens and back, it is as loud as it was.
      await act('mute', { muted: true })
      await expect.poll(() => app.isHeard(id)).toBe(false)
      expect(await act('mute', { muted: false })).toMatchObject({ volume: 40 })
      await post('/api/presentation/clear-temporary')
      await act('show', {})
      await expect.poll(() => app.isHeard(id)).toBe(true)
      expect(app.volumeOf(id)).toBe(40)
      expect(await read(id)).toMatchObject({ volume: 40, muted: false })

      // Whoever moves it while the sound is off wants to hear it.
      await act('mute', { muted: true })
      expect(await act('volume', { percent: 60 })).toMatchObject({
        volume: 60,
        muted: false,
      })
      await expect.poll(() => app.isHeard(id)).toBe(true)

      expect(await act('volume', { percent: 250 })).toMatchObject({
        volume: 100,
      })
      expect(await act('volume', { percent: -5 })).toMatchObject({ volume: 0 })
      const wrong = await api.post(`/api/web-pages/${id}/volume`, {
        data: { percent: 'loud' },
      })
      expect(wrong.status()).toBe(400)
      expect(await read(id)).toMatchObject({ volume: 0 })
    })

    test('hiding it, or showing something else, takes it off and silences it', async () => {
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      const takeOff = [
        () => post('/api/presentation/clear'),
        () => post('/api/presentation/clear-temporary'),
        showSong,
      ]
      for (const leave of takeOff) {
        await post(`/api/web-pages/${page.id}/show`)
        await expect.poll(() => app.isHeard(page.id)).toBe(true)
        await leave()
        expect(await pageOnScreens()).toBeNull()
        await expect.poll(() => app.isHeard(page.id)).toBe(false)
        // It waits as it was left.
        expect((await read(page.id))?.status).toBe('ready')
      }
    })

    test('shown while it loads, it goes up once it is there', async () => {
      app.loadsAtOnce = false
      const page = await open(CAMP)
      await post(`/api/web-pages/${page.id}/show`)
      expect((await screens()).temporaryContent?.type).toBe('song')
      expect(await read(page.id)).toMatchObject({ isWaiting: true })
      app.load(page.id)
      await expect.poll(pageOnScreens).toBe(page.id)
    })

    test('a page that loads after the operator went on stays off', async () => {
      app.loadsAtOnce = false
      const page = await open(CAMP)
      await post(`/api/web-pages/${page.id}/show`)
      await showSong()
      app.load(page.id)
      await waitUntilReady(page.id)
      expect(await pageOnScreens()).toBeNull()
    })

    test('a site that does not answer leaves the screens as they were', async () => {
      const page = await open(DEAD)
      await post(`/api/web-pages/${page.id}/show`)
      await expect
        .poll(() => read(page.id))
        .toMatchObject({ status: 'failed', error: 'unreachable' })
      expect((await screens()).temporaryContent?.type).toBe('song')
    })

    test('sent somewhere that does not load, a page stays as it was', async () => {
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      await post(`/api/web-pages/${page.id}/show`)
      const answer = await api.post(`/api/web-pages/${page.id}/navigate`, {
        data: { address: DEAD },
      })
      expect(answer.status()).toBe(422)
      expect(await answer.json()).toEqual({ error: 'unreachable' })
      expect(app.of(page.id).map(({ type }) => type)).not.toContain('navigate')

      // A dead link in the page itself: the operator reads why.
      app.report({ page: page.id, notLoaded: true })
      await expect
        .poll(() => read(page.id))
        .toMatchObject({ status: 'ready', error: 'unreachable' })
      expect(await pageOnScreens()).toBe(page.id)
      const url = 'https://camp.test/rooms'
      app.report({ page: page.id, url, loaded: true })
      await expect.poll(() => read(page.id)).toMatchObject({ url, error: null })
    })

    test('sent somewhere slow, the page stays with what was asked for last', async () => {
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      await post(`/api/web-pages/${page.id}/show`)
      const act = (action: string, data: object = {}) =>
        post<ClientPage>(`/api/web-pages/${page.id}/${action}`, data)
      const moves = () =>
        app
          .of(page.id)
          .filter(({ type }) => ['navigate', 'back', 'reload'].includes(type))

      const slow = act('navigate', { address: SLOW })
      await read(page.id)
      await act('navigate', { address: 'camp.test/rooms' })
      await slow
      expect(moves()).toEqual([
        expect.objectContaining({ url: 'https://camp.test/rooms' }),
      ])

      const slowAgain = act('navigate', { address: SLOW })
      await read(page.id)
      await act('back')
      await slowAgain
      expect(moves().map(({ type }) => type)).toEqual(['navigate', 'back'])

      // With nothing asked for after it, it goes there.
      await act('navigate', { address: SLOW })
      expect(moves().at(-1)).toMatchObject({ url: `https://${SLOW}/` })
    })

    test('what is typed above a page goes there when it is an address, else to Google', async () => {
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      const goTo = async (address: string) => {
        app.commands.length = 0
        const answer = await api.post(`/api/web-pages/${page.id}/navigate`, {
          data: { address },
        })
        const { error } = (await answer.json()) as { error?: string }
        if (error) return error
        const move = () =>
          app.of(page.id).find((command) => command.type === 'navigate')
        await expect.poll(move, address).toBeTruthy()
        return (move() as { url: string }).url
      }
      const words = [
        'Cât de mare ești',
        'camp',
        'camp.',
        'Ioan 3:16',
        '3:16',
        '3.16',
        '127.1',
        'Q&A #1 50%+',
        'what is 5/3?',
      ]
      for (const text of words) {
        const url = new URL(await goTo(`  ${text} `))
        expect(`${url.origin}${url.pathname}`, text).toBe(
          'https://www.google.com/search',
        )
        expect([...url.searchParams], text).toEqual([['q', text]])
      }
      for (const [address, url] of [
        ['songs.test', 'https://songs.test/'],
        ['http://songs.test/a b?q=1', 'http://songs.test/a%20b?q=1'],
        ['192.0.2.7:8080/camera', 'https://192.0.2.7:8080/camera'],
      ] as const) {
        expect(await goTo(address), address).toBe(url)
      }
      // This computer's pages and files stay out, and are nothing to search for.
      for (const own of [
        'localhost:3000',
        '127.0.0.1:3000/api/songs',
        'http://127.1/',
        'http://app.localhost/',
        'here.test',
      ]) {
        expect(await goTo(own), own).toBe('own')
      }
      for (const none of ['', ' ', 'file:///etc/hosts', 'http://camp']) {
        expect(await goTo(none), none).toBe('address')
      }
    })

    test('the page of the control room’s button waits as it was left, however many others open', async () => {
      const quick = () => post<ClientPage>('/api/web-pages/quick')
      const page = await quick()
      expect(page).toMatchObject({
        isQuick: true,
        url: 'https://www.google.com/',
      })
      expect(await pageOnScreens()).toBeNull()
      await waitUntilReady(page.id)
      const url = 'https://songs.test/psalms'
      app.report({ page: page.id, url, title: 'Psalms', loaded: true })
      await expect.poll(() => read(page.id)).toMatchObject({ url })

      // Only three stay open: any other goes before it.
      const others: string[] = []
      for (const address of ['one.test', 'two.test', 'three.test']) {
        others.push((await open(address)).id)
      }
      expect((await openPages()).map(({ id }) => id)).toEqual([
        page.id,
        ...others.slice(1),
      ])
      expect(await quick()).toMatchObject({ id: page.id, url })

      // Shown, it stays on the screens while the next one is got ready.
      await post(`/api/web-pages/${page.id}/show`)
      const next = await quick()
      expect(next.id).not.toBe(page.id)
      expect(next.url).toBe('https://www.google.com/')
      expect(await pageOnScreens()).toBe(page.id)
      expect(await quick()).toMatchObject({ id: next.id })

      // One that stopped opens again where it was.
      app.report({ page: next.id, url, loaded: true })
      await expect.poll(() => read(next.id)).toMatchObject({ url })
      app.report({ page: next.id, gone: true })
      await expect
        .poll(async () => (await read(next.id))?.status)
        .toBe('failed')
      const again = await quick()
      expect(again).toMatchObject({ url, isQuick: true, status: 'loading' })
      expect(await read(next.id)).toBeUndefined()
    })

    test('a page used before is offered by its own name, and by the address it had', async () => {
      const usedLast = async () => {
        await post(`/api/web-pages/${page.id}/show`)
        const { used } = await answerOf<{ used: unknown[] }>(
          await api.get('/api/web-pages'),
        )
        return used[0]
      }
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      const camp = { url: `https://${CAMP}`, title: 'Summer camp' }
      expect(await usedLast()).toEqual(camp)

      // A link in it leads elsewhere: that name is not the camp's.
      const url = 'https://songs.test/psalms'
      app.report({ page: page.id, url, title: 'Psalms', loaded: true })
      await expect.poll(() => read(page.id)).toMatchObject({ title: 'Psalms' })
      expect(await usedLast()).toEqual(camp)

      // Another address typed: that one, by its site when it has no title.
      const film = 'https://films.test/camp.mp4'
      await post(`/api/web-pages/${page.id}/navigate`, { address: film })
      app.report({ page: page.id, url: film })
      app.report({ page: page.id, url: film, loaded: true })
      await expect
        .poll(() => read(page.id))
        .toMatchObject({ title: 'films.test' })
      expect(await usedLast()).toEqual({ url: film, title: 'films.test' })

      // On to a page with a title, and back to the one without.
      app.report({ page: page.id, url })
      app.report({ page: page.id, url, title: 'Psalms', loaded: true })
      await expect.poll(() => read(page.id)).toMatchObject({ title: 'Psalms' })
      app.report({ page: page.id, url: film })
      await expect
        .poll(() => read(page.id))
        .toMatchObject({ title: 'films.test' })
      expect(await usedLast()).toEqual({ url: film, title: 'films.test' })
    })

    test('a name a person gave stands for that address alone', async () => {
      const named = { address: CAMP, title: 'Camp sign-up' }
      const page = await post<ClientPage>('/api/web-pages/open', named)
      await waitUntilReady(page.id)
      expect(await read(page.id)).toMatchObject({ title: 'Camp sign-up' })
      app.report({
        page: page.id,
        url: 'https://camp.test/photos',
        title: 'Photos',
        loaded: true,
      })
      await expect.poll(() => read(page.id)).toMatchObject({ title: 'Photos' })
      await post(`/api/web-pages/${page.id}/show`)
      const { used } = await answerOf<{ used: unknown[] }>(
        await api.get('/api/web-pages'),
      )
      expect(used[0]).toEqual({
        url: `https://${CAMP}`,
        title: 'Camp sign-up',
      })
    })

    test('no page of this computer can be opened, however it is written', async ({
      baseURL,
    }) => {
      const port = new URL(baseURL as string).port
      for (const address of [
        `localhost:${port}`,
        `http://127.0.0.1:${port}/api/songs`,
        '127.1',
        'http://2130706433/',
        'http://0.0.0.0/',
        'http://[::1]/',
        'http://[::ffff:127.0.0.1]/',
        'http://app.localhost/',
        `http://here.test:${port}/`,
        `http://here-mapped.test:${port}/`,
      ]) {
        const answer = await api.post('/api/web-pages/open', {
          data: { address },
        })
        expect(await answer.json(), address).toEqual({ error: 'own' })
      }
      for (const address of ['', 'summer camp', 'file:///etc/hosts', 'camp']) {
        const answer = await api.post('/api/web-pages/open', {
          data: { address },
        })
        expect(await answer.json(), address).toEqual({ error: 'address' })
      }
      expect(app.commands).toEqual([])
    })

    test('a name that leads to this computer only once it was let in is not asked', async () => {
      const page = await open('moves.test')
      await expect
        .poll(() => read(page.id))
        .toMatchObject({ status: 'failed', error: 'unreachable' })
    })

    for (const [by, url] of [
      ['its address', 'http://127.0.0.1:3000/'],
      // Any name can lead here (127.0.0.1.nip.io); this one does in the tests.
      ['a name', 'http://here.test:3000/'],
    ]) {
      test(`a page that leads to this computer by ${by} is closed and taken off`, async () => {
        const page = await open(CAMP)
        await waitUntilReady(page.id)
        await post(`/api/web-pages/${page.id}/show`)
        app.report({ page: page.id, url })
        await expect.poll(pageOnScreens).toBeNull()
        expect(await read(page.id)).toMatchObject({
          status: 'failed',
          error: 'own',
        })
        await app.waitFor(page.id, { type: 'close' })
      })
    }

    test('a section is chosen without putting the page on the screens', async () => {
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      const section = { x: 0.1, y: 0.2, width: 0.5, height: 0.25 }
      const path = `/api/web-pages/${page.id}/section`
      expect(await post<ClientPage>(path, { section })).toMatchObject({
        section,
      })
      await app.waitFor(page.id, { type: 'section', section })
      expect((await screens()).temporaryContent?.type).toBe('song')

      // Nothing but a part of the page is one: what was chosen stays.
      for (const wrong of [
        undefined,
        {},
        { ...section, x: 0.6 },
        { ...section, y: -0.1 },
        { ...section, width: 0 },
        { ...section, height: '0.25' },
      ]) {
        const answer = await api.post(path, { data: { section: wrong } })
        expect(answer.status(), JSON.stringify(wrong)).toBe(400)
      }
      expect(await read(page.id)).toMatchObject({ section })

      // Zoomed in, the page is enlarged less for its section: that takes in more
      // around it, and still fills the screens. It is as chosen again after.
      const zoom = `/api/web-pages/${page.id}/zoom`
      const zoomedIn = await post<ClientPage>(zoom, { percent: 300 })
      expect(zoomedIn.section?.x).toBeCloseTo(0.05)
      expect(zoomedIn.section?.y).toBeCloseTo(0.175)
      expect(zoomedIn.section?.width).toBeCloseTo(0.6)
      expect(zoomedIn.section?.height).toBeCloseTo(0.3)
      await app.waitFor(page.id, { type: 'section', section: zoomedIn.section })
      expect(await post(zoom, { percent: 100 })).toMatchObject({ section })

      await post(`/api/web-pages/${page.id}/show`)
      expect(await pageOnScreens()).toBe(page.id)
      expect(await read(page.id)).toMatchObject({ section })
      await post(path, { section: null })
      await app.waitFor(page.id, { type: 'section', section: null })
      expect(await read(page.id)).toMatchObject({ section: null })
      expect(await pageOnScreens()).toBe(page.id)
    })

    test('no screen is ever sent what is beside the section, only who works the page', async ({
      baseURL,
    }) => {
      app.picture = Buffer.from('all of the page')
      app.sectionPicture = Buffer.from('its section')
      const asViewer = await addUser(baseURL as string, ['displays.view'])
      const asOperator = await addUser(baseURL as string, [
        'control_room.control',
      ])
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      const picture = `${baseURL}/api/web-pages/${page.id}/stream.mjpg`
      const sees = async (url: string, who: RequestInit) => {
        const seen = watch(await fetch(url, who))
        await expect.poll(() => seen.text).toMatch(/all of|section/)
        return seen
      }
      await post(`/api/web-pages/${page.id}/show`)
      const screen = await sees(picture, asViewer)
      expect(screen.text).toContain('all of the page')

      // Chosen while screens watch: from then on they get the section alone.
      const video = new WebSocket(
        `${picture.replace('http', 'ws').replace('.mjpg', '')}?as=screen`,
        { headers: asOperator.headers } as never,
      )
      await new Promise((resolve) => {
        video.onopen = resolve
      })
      const section = { x: 0, y: 0, width: 0.5, height: 0.5 }
      await post(`/api/web-pages/${page.id}/section`, { section })
      await expect.poll(() => video.readyState).toBe(WebSocket.CLOSED)
      await expect.poll(() => screen.text).toContain('its section')
      const ofSection = [
        await sees(picture, asViewer),
        // A screen on the operator's own computer is one too.
        await sees(`${picture}?as=screen`, asOperator),
      ]
      const preview = await sees(picture, asOperator)
      expect(preview.text).toContain('all of the page')
      const frames = preview.text.length
      await expect.poll(() => preview.text.length).toBeGreaterThan(2 * frames)
      for (const { text } of ofSection) expect(text).not.toContain('all of')
      expect(screen.text.split('its section').slice(1).join()).not.toContain(
        'all of',
      )

      await post(`/api/web-pages/${page.id}/section`, { section: null })
      for (const seen of [screen, ...ofSection]) {
        await expect.poll(() => seen.text).toMatch(/section[^]*all of/)
      }
      // Taken off the screens, the page is the operator's alone again.
      await showSong()
      for (const seen of [screen, ...ofSection]) {
        await expect.poll(() => seen.hasEnded).toBe(true)
      }
      expect(preview.hasEnded).toBe(false)
      preview.stop()
      app.picture = null
      app.sectionPicture = null
    })

    test('only who may present uses a page, and only as a person can', async ({
      baseURL,
    }) => {
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      const socketUrl = `${(baseURL as string).replace('http', 'ws')}/api/web-pages/${page.id}/input`
      const connect = (headers: Record<string, string>) =>
        new Promise<WebSocket | null>((resolve) => {
          const socket = new WebSocket(socketUrl, { headers } as never)
          socket.onopen = () => resolve(socket)
          socket.onerror = () => resolve(null)
        })
      expect(await connect({})).toBeNull()

      const { cookies } = await api.storageState()
      const cookie = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
      const socket = await connect({ cookie })
      if (!socket) throw new Error('the operator was refused')
      const click = { kind: 'down', x: 0.25, y: 0.5, clicks: 1 }
      for (const message of [
        { kind: 'script', text: 'alert(1)' },
        { ...click, x: 7 },
        { kind: 'key', key: 'F12' },
        click,
        { kind: 'text', text: 'Pâine și vin' },
      ]) {
        socket.send(JSON.stringify(message))
      }
      await app.waitFor(page.id, {
        input: { kind: 'text', text: 'Pâine și vin' },
      })
      expect(
        app
          .of(page.id)
          .flatMap((command) =>
            command.type === 'input' ? [command.input] : [],
          ),
      ).toEqual([click, { kind: 'text', text: 'Pâine și vin' }])
      socket.close()
    })

    test('an account turned off is cut off from the page it has open', async ({
      baseURL,
    }) => {
      const operator = await addUser(baseURL as string, [
        'control_room.control',
        'displays.view',
      ])
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      const path = `/api/web-pages/${page.id}`
      const connect = (what: string) =>
        new Promise<WebSocket>((resolve, reject) => {
          const url = `${baseURL}${path}/${what}`.replace('http', 'ws')
          const { headers } = operator
          const socket = new WebSocket(url, { headers } as never)
          socket.onopen = () => resolve(socket)
          socket.onerror = () => reject(new Error(`${what} was refused`))
        })
      const sockets = await Promise.all(['input', 'stream'].map(connect))
      // Where there is no cookie (macOS, over the internet), by its address:
      // these and the picture alone.
      const token = operator.headers.Cookie.split('=')[1]
      const byAddress = new WebSocket(
        `${baseURL}${path}/input?token=${token}`.replace('http', 'ws'),
      )
      await expect.poll(() => byAddress.readyState).toBe(WebSocket.OPEN)
      sockets.push(byAddress)
      const list = await fetch(`${baseURL}/api/web-pages?token=${token}`)
      expect(list.status).toBe(403)

      const picture = await fetch(`${baseURL}${path}/stream.mjpg`, operator)
      let pictureEnded = false
      picture.body
        ?.pipeTo(new WritableStream())
        .finally(() => {
          pictureEnded = true
        })
        .catch(() => undefined)
      expect(picture.status).toBe(200)

      await api.put(`/api/users/${operator.id}`, { data: { isActive: false } })
      await expect
        .poll(() => sockets.map(({ readyState }) => readyState))
        .toEqual(Array(3).fill(WebSocket.CLOSED))
      await expect.poll(() => pictureEnded).toBe(true)
      await api.delete(`/api/users/${operator.id}`)
    })

    test('the addresses used are only for who may present', async ({
      baseURL,
    }) => {
      const page = await open(`${CAMP}?key=made-up`)
      await waitUntilReady(page.id)
      await post(`/api/web-pages/${page.id}/show`)
      const { used } = await answerOf<{ used: { url: string }[] }>(
        await api.get('/api/web-pages'),
      )
      expect(used[0]?.url).toContain('key=made-up')

      const reader = await addUser(baseURL as string, ['settings.view'])
      for (const path of [
        '/api/web-pages',
        '/api/settings/app_settings',
        '/api/settings/app_settings/web_pages_used',
      ]) {
        const answer = await fetch(`${baseURL}${path}`, reader)
        expect(await answer.text(), path).not.toContain('made-up')
      }
      await api.delete(`/api/users/${reader.id}`)
    })

    test('a name and password typed in an address are never kept, however it is saved', async () => {
      const { id } = await post<{ id: number }>('/api/schedules', {
        title: 'E2E Signed In Address',
      })
      const saved = async () =>
        answerOf<{ items: { id: number; itemConfig: { url: string } }[] }>(
          await api.get(`/api/schedules/${id}`),
        )
      const withSignIn = {
        url: `https://choir:made-up-word@${CAMP}`,
        title: 'Camera',
      }
      // Straight into the presentation: nobody opened it before.
      await post(`/api/schedules/${id}/items`, {
        media: { itemType: 'web_page', itemConfig: withSignIn },
      })
      const [added] = (await saved()).items
      expect(added?.itemConfig.url).toBe(`https://${CAMP}`)

      const changed = await api.put(
        `/api/schedules/${id}/items/${added?.id}/config`,
        { data: { itemConfig: withSignIn } },
      )
      expect(changed.ok()).toBe(true)
      expect(JSON.stringify(await saved())).not.toContain('made-up-word')
      await api.delete(`/api/schedules/${id}`)
    })

    test('a presentation shows its web page when a person moves to it', async () => {
      const program = await addProgram({ autoplaySeconds: null })
      await post(`/api/schedules/${program}/run`)
      expect((await screens()).temporaryContent?.type).toBe('announcement')

      // It loads while the slide before it is shown, for the operator alone.
      await expect
        .poll(async () => (await openPages()).at(-1))
        .toMatchObject({
          url: `https://${CAMP}`,
          title: 'Summer camp',
          status: 'ready',
        })
      expect((await screens()).temporaryContent?.type).toBe('announcement')

      await post(`/api/schedules/${program}/steps/1/present`)
      expect((await screens()).temporaryContent).toEqual(
        expect.objectContaining({
          type: 'web_page',
          data: expect.objectContaining({
            scheduleId: program,
            scheduleItemIndex: 1,
          }),
        }),
      )
      await api.delete(`/api/schedules/${program}`)
    })

    test('a new address leaves the page on the screens until the new one is there', async () => {
      const program = await addProgram({ autoplaySeconds: null })
      const { items } = await answerOf<{ items: { id: number }[] }>(
        await api.get(`/api/schedules/${program}`),
      )
      const itemId = items[1]?.id
      const present = () => post(`/api/schedules/${program}/steps/1/present`)
      await present()
      await expect.poll(pageOnScreens).not.toBeNull()
      const shown = (await pageOnScreens()) as string
      /** On the screens for real: the desktop app still holds it. */
      const expectShown = async () => {
        expect(await pageOnScreens()).toBe(shown)
        expect((await read(shown))?.status).toBe('ready')
        expect(app.of(shown).map(({ type }) => type)).not.toContain('close')
      }

      const next = { url: 'https://camp.test/2028', title: 'Camp 2028' }
      const config = `/api/schedules/${program}/items/${itemId}/config`
      const saved = await api.put(config, { data: { itemConfig: next } })
      expect(saved.ok()).toBe(true)
      app.loadsAtOnce = false
      const opened = () =>
        app.commands.findLast(({ type }) => type === 'open')?.page as string

      // Opened for the operator alone: the church goes on seeing the page.
      await post('/api/web-pages/open', {
        address: next.url,
        title: next.title,
        itemId,
        scheduleId: program,
      })
      expect(opened()).not.toBe(shown)
      await expectShown()

      // Asked for on the screens, it does not load.
      await present()
      await expectShown()
      app.report({ page: opened(), gone: true })
      await expect
        .poll(async () => (await read(opened()))?.status)
        .toBe('failed')
      await expectShown()

      await present()
      await expectShown()
      app.load(opened())
      await expect.poll(pageOnScreens).toBe(opened())
      await api.delete(`/api/schedules/${program}`)
    })

    test('a presentation that runs by itself passes its web page by', async () => {
      const program = await addProgram({ autoplaySeconds: 1, loop: true })
      await post(`/api/schedules/${program}/run`)
      const seen = new Set<number | undefined>()
      await expect
        .poll(async () => {
          const content = (await screens()).temporaryContent
          expect(content?.type).not.toBe('web_page')
          if (content && 'scheduleItemIndex' in content.data) {
            seen.add(content.data.scheduleItemIndex)
          }
          return [...seen].sort()
        })
        .toEqual([0, 2])
      await post('/api/schedules/automation/stop')
      expect(app.commands).toEqual([])
      await api.delete(`/api/schedules/${program}`)
    })

    test('a countdown at zero waits for a person before the web page', async () => {
      await turnCountdown(api, true)
      const itemConfig = countdownConfig({ atZero: 'continue' })
      const program = await addProgram({ autoplaySeconds: null }, [
        { media: { itemType: 'countdown', itemConfig } },
        CAMP_ITEM,
      ])
      await post(`/api/schedules/${program}/run`)
      await leaveSeconds(api, 0.5)
      await expect
        .poll(async () => (await screens()).temporaryContent?.countdown?.ended)
        .toBe('zero')
      // What its zero does is done by the time it is saved, but for the next
      // slide: longer than that takes to go up.
      await new Promise((resolve) => setTimeout(resolve, 500))
      expect(await pageOnScreens()).toBeNull()
      expect((await screens()).temporaryContent?.countdown?.ended).toBe('zero')

      await post(`/api/schedules/${program}/steps/1/present`)
      await expect.poll(pageOnScreens).not.toBeNull()
      await api.delete(`/api/schedules/${program}`)
      await forgetCountdownSetting(api)
    })

    test('without the desktop app there is none, and one shown comes off', async () => {
      const page = await open(CAMP)
      await waitUntilReady(page.id)
      await post(`/api/web-pages/${page.id}/show`)
      app.unlink()
      await expect.poll(pageOnScreens).toBeNull()
      expect((await screens()).temporaryContent).toBeNull()
      const answer = await api.post('/api/web-pages/open', {
        data: { address: CAMP },
      })
      expect(await answer.json()).toEqual({ error: 'no_app' })
      // This computer's own pages are refused as such all the same.
      const own = await api.post('/api/web-pages/open', {
        data: { address: 'http://127.0.0.1:3000' },
      })
      expect(await own.json()).toEqual({ error: 'own' })
    })

    test('a page asked for while the desktop app still starts goes up once it is there', async ({
      baseURL,
    }) => {
      const program = await addProgram({ autoplaySeconds: null })
      app.unlink()
      await expect
        .poll(async () =>
          answerOf<{ isAvailable: boolean }>(await api.get('/api/web-pages')),
        )
        .toMatchObject({ isAvailable: false })
      await post(`/api/schedules/${program}/steps/1/present`)
      expect(await pageOnScreens()).toBeNull()
      await app.link(baseURL as string)
      await expect.poll(pageOnScreens).not.toBeNull()

      // With none at all, the operator reads why.
      app.unlink()
      await expect.poll(pageOnScreens).toBeNull()
      await post(`/api/schedules/${program}/steps/1/present`)
      await expect
        .poll(async () => (await openPages()).at(-1))
        .toMatchObject({ status: 'failed', error: 'no_app' })
      await api.delete(`/api/schedules/${program}`)
    })

    test('the desktop app is taken only with its token', async ({
      baseURL,
    }) => {
      const other = new FakeWebPageApp()
      await expect(other.link(baseURL as string, 'guess')).rejects.toThrow()
      expect(SHELL_TOKEN).not.toBe('guess')
    })

    /** Someone with these permissions alone, and what they sign in with. */
    async function addUser(baseURL: string, permissions: string[]) {
      const id = await createUser(api, permissions)
      const token = await loginToken(baseURL, id)
      return { id, headers: { Cookie: `user_auth=${token}` } }
    }

    async function addProgram(
      automation: object,
      items: object[] = [note('Welcome'), CAMP_ITEM, note('Goodbye')],
    ) {
      const { id } = await post<{ id: number }>('/api/schedules', {
        title: 'E2E Web Page Program',
        automation,
      })
      for (const item of items) await post(`/api/schedules/${id}/items`, item)
      return id
    }
  })

/** Reads a stream of pictures as it comes, until it ends or is let go of. */
function watch(answer: Response) {
  const reader = (answer.body as ReadableStream<Uint8Array>).getReader()
  const seen = {
    text: '',
    hasEnded: false,
    stop: () => void reader.cancel(),
  }
  const read = async () => {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      seen.text += Buffer.from(value).toString('latin1')
    }
  }
  void read()
    .catch(() => {})
    .finally(() => {
      seen.hasEnded = true
    })
  return seen
}

test('a web view of the desktop app holds nothing of the computer or the app', () => {
  const read = (file: string) =>
    JSON.parse(readFileSync(join(TAURI_DIR, file), 'utf8'))
  // An address for files is open to every web view: a page could read them.
  const { security } = read('tauri.conf.json').app
  expect(security.assetProtocol?.enable ?? false).toBe(false)

  // Commands go by web view, never by window: a web page lies in the
  // projector's window, or in the app's own.
  for (const file of readdirSync(join(TAURI_DIR, 'capabilities'))) {
    const { platforms, windows, webviews = [] } = read(`capabilities/${file}`)
    if (platforms?.includes('iOS')) continue
    expect(windows, file).toBeUndefined()
    const patterns = (webviews as string[]).map(
      (name) => new RegExp(`^${name.replaceAll('*', '.*')}$`),
    )
    expect(
      patterns.filter((pattern) => pattern.test('web-page-1')),
      file,
    ).toEqual([])
  }
})

test('no other site can put Church Hub in a frame of its own', async ({
  request,
}) => {
  for (const path of ['/', '/index.html', '/present']) {
    const policy = (await request.get(path)).headers()[
      'content-security-policy'
    ]
    const [, ...allowed] = policy
      ?.match(/frame-ancestors[^;]*/)?.[0]
      .split(' ') ?? ['']
    expect(allowed, path).toContain("'self'")
    // Only the app's own webviews and this computer: no site, no wildcard.
    for (const source of allowed.filter((it) => it !== "'self'")) {
      expect(source).toMatch(
        /^(tauri|https?):\/\/(tauri\.)?localhost(:\*)?$|^http:\/\/127\.0\.0\.1:\*$/,
      )
    }
  }
  const { csp } = JSON.parse(
    readFileSync(join(TAURI_DIR, 'tauri.conf.json'), 'utf8'),
  ).app.security
  expect(csp).toContain("frame-ancestors 'self';")
})

test('the church’s other devices never show the slide before the page as live', async ({
  request,
}) => {
  test.setTimeout(300_000)
  const s3 = new FakeS3()
  const service = new SyncService()
  const pc = new ExtraServer()
  const app = new FakeWebPageApp()
  await s3.start()
  await service.start(s3.endpoint, { SYNC_COMPACT_AFTER: '100000' })
  try {
    await pc.start({
      CHURCH_HUB_SHELL_TOKEN: SHELL_TOKEN,
      CHURCH_HUB_TEST_WEB_PAGES: 'true',
      CHURCH_HUB_SYNC_URL: service.url,
      CHURCH_HUB_BACKEND_URL: service.url,
      CHURCH_HUB_SIGNALING_URL: service.url,
    })
    const api = await pc.adminRequest()
    const post = async <T>(path: string, data: object = {}) =>
      answerOf<T>(await api.post(path, { data }))
    await app.link(pc.baseURL)
    await post('/api/sync/cloud', { serviceUrl: service.url })
    const users = await answerOf<{ id: number; isSuperAdmin: boolean }[]>(
      await api.get('/api/auth/local-users'),
    )
    const admin = users.find(({ isSuperAdmin }) => isSuperAdmin)?.id as number
    const phone = await mintDevice(api, admin, 'E2E phone')
    /** What a phone away from the church's network is told is on the screens. */
    const seenAway = async () => {
      const { state } = await liveSnapshot(request, service.url, phone)
      return state?.isHidden ? null : (state?.temporaryContent?.type ?? null)
    }

    const slides = [{ content: '<p>Verse</p>', sortOrder: 0 }]
    const song = { title: 'E2E Song Before The Page', slides }
    const { id: songId } = await post<{ id: number }>('/api/songs', song)
    const showSong = async () => {
      await post('/api/presentation/temporary-song', { songId, slideIndex: 0 })
      await expect.poll(seenAway, { timeout: 60_000 }).toBe('song')
    }
    const { id } = await post<ClientPage>('/api/web-pages/open', {
      address: CAMP,
    })
    const isReady = async () =>
      (
        await answerOf<{ pages: ClientPage[] }>(await api.get('/api/web-pages'))
      ).pages.some((page) => page.id === id && page.status === 'ready')
    await expect.poll(isReady).toBe(true)

    await showSong()
    await post(`/api/web-pages/${id}/show`)
    await expect.poll(seenAway).not.toBe('song')
    // What comes after the page reaches them again, hidden or shown.
    await showSong()
    await post(`/api/web-pages/${id}/show`)
    await post('/api/presentation/clear')
    await expect.poll(seenAway).toBeNull()
  } finally {
    app.unlink()
    await pc.dispose()
    await service.dispose()
    await s3.stop()
  }
})

test('a server that starts again shows no page', async () => {
  test.setTimeout(180_000)
  const server = new ExtraServer()
  const env = {
    CHURCH_HUB_SHELL_TOKEN: SHELL_TOKEN,
    CHURCH_HUB_TEST_WEB_PAGES: 'true',
  }
  const app = new FakeWebPageApp()
  await server.start(env)
  try {
    const api = await server.adminRequest()
    await app.link(server.baseURL)
    const opened = await api.post('/api/web-pages/open', {
      data: { address: CAMP },
    })
    const { id } = await answerOf<ClientPage>(opened)
    await api.post(`/api/web-pages/${id}/show`)
    const content = async () =>
      (
        await answerOf<PresentationState>(
          await api.get('/api/presentation/state'),
        )
      ).temporaryContent
    await expect.poll(async () => (await content())?.type).toBe('web_page')

    await server.crash()
    await server.start(env)
    expect(await content()).toBeNull()
  } finally {
    app.unlink()
    await server.stop()
  }
})
