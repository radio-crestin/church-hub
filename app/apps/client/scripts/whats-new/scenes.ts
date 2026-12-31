import type { Page } from '@playwright/test'

import type { VideoScript } from './types'

/**
 * The menu of a computer whose version is too old to sync, with a change
 * waiting: the one that films it is this version, which isn't.
 */
async function showTooOldToSync(page: Page) {
  const lastSyncAt = Date.now() - 26 * 60 * 60 * 1000
  await page.route('**/api/backend/status', (route) =>
    route.fulfill({
      json: {
        data: {
          sync: {
            enabled: true,
            unreachableSince: null,
            updateRequired: true,
            waitsForService: false,
            lastSyncAt,
            pendingCount: 1,
            nextRetryAt: null,
          },
          relay: { enabled: false, unreachableSince: null },
        },
      },
    }),
  )
}

/**
 * v0.1.129's video.
 *
 * Each scene is filmed in both languages: what it presses is found by its test
 * id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.129',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'mixed-versions',
      highlight: 0,
      say: {
        en: 'The computers in your church no longer have to be updated on the same day. Edit a song on an older one, and nothing gets lost on the others.',
        ro: 'Nu mai trebuie să actualizezi toate calculatoarele bisericii în aceeași zi. Poți modifica o cântare pe un calculator cu o versiune mai veche fără să se piardă nimic pe celelalte.',
      },
      film: async ({ page, api, demo, hand, start }) => {
        const songId = demo.songIds[3]
        const { title: before } = (
          await (await api.get(`/api/songs/${songId}`)).json()
        ).data as { title: string }
        await page.goto(`/songs/${songId}/edit`)
        const save = page.getByTestId('song-editor-save')
        const title = page
          .getByTestId('song-editor-details')
          .getByRole('textbox')
          .first()
        await title.waitFor()
        await hand.rest(1000)
        start()
        await hand.rest(1500)
        await hand.click(title)
        await page.keyboard.press('End')
        await hand.type(' nostru')
        await hand.rest(800)
        await hand.click(save)
        await save.waitFor({ state: 'hidden' })
        await hand.rest(4000)
        // As it was, for the other language's film.
        const restored = await api.post('/api/songs', {
          data: { id: songId, title: before },
        })
        if (!restored.ok()) throw new Error(await restored.text())
      },
    },
    {
      id: 'update-to-sync',
      highlight: 1,
      isPoster: true,
      say: {
        en: 'And if a version is too old to sync, Church Hub tells you. Everything else keeps working, and your changes wait on this computer until you update.',
        ro: 'Iar dacă versiunea e prea veche pentru sincronizare, Church Hub te anunță. Restul funcționează ca înainte, iar modificările tale rămân pe acest calculator până faci actualizarea.',
      },
      film: async ({ page, hand, start }) => {
        await showTooOldToSync(page)
        await page.goto('/songs')
        const row = page.getByTestId('backend-status-indicator')
        await row.waitFor()
        await hand.rest(1200)
        start()
        await hand.move(row)
        await hand.rest(1500)
        await hand.click(row)
        await page.getByTestId('update-to-sync').waitFor()
        await hand.rest(2500)
        await hand.move(page.getByTestId('update-to-sync-button'))
        await hand.rest(5000)
      },
    },
  ],
}
