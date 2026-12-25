import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { APIRequestContext } from '@playwright/test'

import type { VideoScript } from './types'
import { buildMidiFile } from '../../e2e/helpers/midi-file'
import { json, present } from '../screenshot-demo'

/**
 * A few songs in the site's category, as its source adds them by book: the
 * demo church has no internet to take the site's own from.
 */
async function seedCantariCrestine(api: APIRequestContext) {
  const categories = await json<{ id: number; name: string }[]>(
    await api.get('/api/categories'),
  )
  const { id: categoryId } = categories.find(
    ({ name }) => name === 'Cântări Creștine',
  )!
  const numbers = [13, 27, 42, 55, 64, 78, 101, 133, 150, 176, 207, 219]
  const songs = await Promise.all(
    numbers.map(async (number) => {
      const numbered = String(number).padStart(3, '0')
      const hits = await json<{ id: number; title: string }[]>(
        await api.get(`/api/songs/search?q=${numbered}`),
      )
      const { id } = hits.find(({ title }) => title.startsWith(numbered))!
      const { title, slides } = await json<{ title: string; slides: object[] }>(
        await api.get(`/api/songs/${id}`),
      )
      return {
        title: title.replace(/^\d+ - /, ''),
        ...{ slides, categoryId, hymnNumber: String(number) },
        tagNames: [number > 200 ? 'Colinde' : 'Laudele Domnului'],
      }
    }),
  )
  await json(await api.post('/api/songs/batch', { data: { songs } }))
}

/**
 * What the video of the next version shows, rewritten for each release (the
 * release-notes skill): a scene for each highlight in written-notes.json, in
 * the video's order, filmed in the running app on the demo church
 * (screenshot-demo.ts). Say what a church can do now, in one or two short
 * sentences; spell out what a voice can't read ("dot ro").
 */
export const videoScript: VideoScript = {
  version: '0.1.119',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'songs',
      highlight: 0,
      speed: 1.3,
      say: {
        en: 'All the songs from cantari crestine dot ro are now in Church Hub. Look for them by book, by theme or by number.',
        ro: 'Toate cântările de pe cântări creștine punct ro sunt acum în Church Hub. Le poți căuta după carte, după temă sau după număr.',
      },
      film: async ({ page, api, hand, start }) => {
        await seedCantariCrestine(api)
        await page.goto('/songs')
        const search = page.locator('main input[type="text"]').first()
        await search.waitFor()
        await hand.rest(1500)
        start()
        await hand.click(
          page.getByText(/^(All tags|Toate etichetele)$/).first(),
        )
        await hand.rest(600)
        await hand.click(page.getByText('Laudele Domnului').last())
        await page.keyboard.press('Escape')
        await hand.rest(1100)
        await hand.click(search)
        await hand.type('isus')
        const song = page.locator('main').getByText('Cântări Creștine').first()
        await song.waitFor()
        await hand.rest(900)
        await hand.click(song)
        await hand.rest(2500)
      },
    },
    {
      id: 'music',
      highlight: 1,
      isPoster: true,
      say: {
        en: "Play a song's MIDI file, and its verses change on the screen in time with the music.",
        ro: 'Pornește fișierul MIDI al unei cântări și strofele se schimbă pe ecran în ritmul muzicii.',
      },
      film: async ({ page, api, hand, start, demo, filesDir }) => {
        const song = await json<{ id: number; slides: unknown[] }>(
          await api.get(`/api/songs/${demo.songIds[0]}`),
        )
        const verses = song.slides.length
        const secondsEach = 3
        writeFileSync(
          join(filesDir, 'Cât de mare ești Isus.mid'),
          buildMidiFile(verses * secondsEach),
        )
        const folder = await json<{ id: number }>(
          await api.post('/api/music/folders', {
            data: { path: filesDir, name: 'MIDI' },
          }),
        )
        await json(await api.post(`/api/music/folders/${folder.id}/sync`))
        const [file] = await json<{ id: number }[]>(
          await api.get(`/api/music/files?folderId=${folder.id}`),
        )
        const timing = `/api/music/files/${file!.id}/timing`
        await json(
          await api.post('/api/music/song-links', {
            data: { links: [{ fileId: file!.id, songId: song.id }] },
          }),
        )
        const verseTimes = song.slides.map((_, verse) => verse * secondsEach)
        await json(await api.put(timing, { data: { verseTimes, repeats: 1 } }))
        // Its sound is made once: before the clip, not in it.
        await json(await api.post(`${timing}/play`, { data: { repeats: 1 } }))
        await json(await api.post(`${timing}/stop`))

        await page.goto('/music')
        await hand.rest(800)
        await page.getByRole('button', { name: /MIDI/ }).first().click()
        const track = page.getByTestId('music-track-row').first()
        await track.waitFor()
        await hand.rest(700)
        start()
        await hand.click(track)
        await hand.click(page.getByTestId('song-show-start'))
        await page.getByTestId('song-show-slide').waitFor()
        await hand.rest(2 * secondsEach * 1000 + 1500)
      },
    },
    {
      id: 'screen',
      highlight: 2,
      say: {
        en: 'Change how a screen looks right from the preview, without leaving the page.',
        ro: 'Poți schimba aspectul unui ecran direct din previzualizare, fără să ieși din pagină.',
      },
      film: async ({ page, api, hand, start, demo }) => {
        await present(api, demo.songIds[0]!, 0)
        await page.goto(`/songs/${demo.songIds[0]}`)
        const screens = page.getByTestId('preview-screen-picker').first()
        await screens.waitFor()
        await hand.rest(1500)
        start()
        await hand.click(screens)
        await hand.rest(900)
        await hand.click(page.getByTestId('preview-screen-edit-1'))
        await page.getByTestId('screen-editor-canvas').waitFor()
        await hand.rest(1400)
        await hand.click(
          page
            .getByTestId('quick-screen-edit')
            .locator('input[value="#000000"]:not([type="color"])')
            .first(),
        )
        await page.keyboard.press('ControlOrMeta+a')
        await hand.type('#17324d')
        await page.keyboard.press('Tab')
        await hand.rest(3000)
      },
    },
    {
      id: 'preview',
      highlight: 3,
      say: {
        en: 'And the preview now shows exactly what the church sees, only smaller.',
        ro: 'Iar acum, în previzualizare vezi exact ce vede biserica, doar că mai mic.',
      },
      film: async ({ page, api, hand, start, demo }) => {
        await present(api, demo.songIds[0]!, 0)
        await page.goto(`/songs/${demo.songIds[0]}`)
        const preview = page.getByTestId('preview-stage-screen').first()
        await preview.waitFor()
        const box = (await preview.boundingBox())!
        // The projector's own page, waiting right over the preview.
        await page.evaluate(({ x, y, width, height }) => {
          const scale = width / innerWidth
          const projector = document.createElement('iframe')
          projector.id = 'projector'
          projector.src = '/screen/1'
          projector.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:9999;opacity:0;pointer-events:none;transform-origin:0 0;transform:translate(${x}px,${y}px) scale(${scale},${height / innerHeight});transition:transform 1.2s ease-in-out`
          document.body.append(projector)
        }, box)
        await hand.rest(3000)
        start()
        await hand.move(preview)
        await hand.rest(1500)
        await page.evaluate(() => {
          const projector = document.getElementById('projector')!
          projector.style.opacity = '1'
          projector.style.transform = 'none'
        })
        await hand.rest(3500)
      },
    },
    {
      id: 'mixing',
      highlight: 4,
      say: {
        en: "The Mixing page is simpler: less text, and one press hides a section you don't use.",
        ro: 'Pagina Mixer e mai simplă, cu mai puțin text și poți ascunde dintr-o apăsare o secțiune pe care n-o folosești.',
      },
      film: async ({ page, api, hand, start }) => {
        await json(
          await api.post('/api/mixing/connect', { data: { kind: 'practice' } }),
        )
        await page.goto('/mixing?view=mixer')
        await page.getByTestId('mixing-desk').waitFor()
        await hand.rest(2000)
        start()
        for (const section of ['pane-toggle-changes', 'pane-toggle-detail']) {
          await hand.click(page.getByTestId(`mixing-${section}`))
          await hand.rest(1100)
        }
        await hand.rest(2000)
      },
    },
  ],
}
