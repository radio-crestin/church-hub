import type { APIRequestContext } from '@playwright/test'

import type { Language, VideoScript } from './types'
import {
  countdownConfig,
  leaveSeconds,
  turnCountdown,
} from '../../e2e/helpers/countdown'

const WORDS = {
  en: {
    program: 'Before the service',
    title: 'The service starts in',
    message: 'Welcome!',
  },
  ro: {
    program: 'Înainte de serviciu',
    title: 'Serviciul începe în',
    message: 'Bine ai venit!',
  },
}

/** A program with music under a countdown that fades it out at zero. */
async function countdownProgram(api: APIRequestContext, language: Language) {
  const { program, title, message } = WORDS[language]
  await turnCountdown(api, true)
  const folders = await (await api.get('/api/music/folders')).json()
  const made = await api.post('/api/schedules', { data: { title: program } })
  const { id } = (await made.json()).data as { id: number }
  for (const [itemType, itemConfig] of [
    [
      'music',
      { source: 'folder', folderId: folders.data[0].id, shuffle: false },
    ],
    ['countdown', countdownConfig({ title, message, fadeMusic: true })],
  ] as const) {
    const added = await api.post(`/api/schedules/${id}/items`, {
      data: { media: { itemType, itemConfig } },
    })
    if (!added.ok()) throw new Error(await added.text())
  }
  return id
}

/**
 * v0.1.126's video.
 *
 * Each scene is filmed in both languages: what it presses is found by its test
 * id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.126',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'one-clock',
      highlight: 0,
      isPoster: true,
      say: {
        en: 'Switch from a song to a verse and back as fast as you like. Only the new slide stays on the projector, with one clock.',
        ro: 'Treci de la o cântare la un verset și înapoi cât de repede vrei. Pe proiector rămâne doar slide-ul nou, cu un singur ceas.',
      },
      film: async ({ page, demo, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        const song = page.getByTestId('schedule-item').nth(1)
        const next = page.getByTestId('schedule-preview-next')
        const previous = page.getByTestId('schedule-preview-prev')
        // The song's last slide: from there, Next is the verse.
        await hand.click(song)
        await hand.rest(800)
        await hand.click(song)
        for (let slide = 2; slide < 4; slide++) await hand.click(next)
        await hand.rest(1500)
        start()
        await hand.rest(1200)
        await hand.click(next)
        await hand.rest(900)
        for (const button of [previous, next, previous, next])
          await hand.click(button)
        await hand.rest(5000)
      },
    },
    {
      id: 'countdown-music',
      highlight: 1,
      say: {
        en: 'And when a countdown reaches zero, the music fades out with it every time, even if it had only just started.',
        ro: 'Iar când numărătoarea inversă ajunge la zero, muzica se oprește treptat de fiecare dată, chiar dacă abia a început.',
      },
      film: async ({ page, api, language, hand, start }) => {
        const id = await countdownProgram(api, language)
        await page.goto(`/schedules/${id}`)
        await page.getByTestId('schedule-item').first().waitFor()
        await api.post(`/api/schedules/${id}/run`)
        await leaveSeconds(api, 6)
        await hand.rest(600)
        start()
        await hand.rest(9000)
      },
    },
  ],
}
