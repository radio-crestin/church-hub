import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { queueSongs, setQueue } from './helpers/queue'
import { selectOption } from './helpers/select-option'

/**
 * The Worship team proposes, the control room answers. On a phone, a
 * worship-team account proposes a song's slide (its menu, with a note) and a
 * Bible passage (a verse's menu, up to a later verse); the operator's
 * Propuneri section (beside Marcaje on the Bible and Songs pages; never in
 * the control room) shows how many wait; the operator presents the slide (it goes
 * live) and dismisses the passage; the proposer sees both answers in their
 * own Propuneri tab, and withdraws a proposal of the song while it waits.
 */

const PROPOSER = ['songs.view', 'bible.view', 'control_room.propose']

let userId: number
let songId: number
let songTitle: string

/** Answers every proposal still waiting, so the counts start from none. */
async function dismissWaiting(request: APIRequestContext) {
  const { data } = await (await request.get('/api/proposals')).json()
  for (const { id, state } of data as { id: string; state: string }[]) {
    if (state === 'waiting') await request.post(`/api/proposals/${id}/dismiss`)
  }
}

test.beforeAll(async ({ request }) => {
  await dismissWaiting(request)
  const user = await request.post('/api/users', {
    data: { name: `E2E Worship ${Date.now()}`, permissions: PROPOSER },
  })
  expect(user.ok()).toBe(true)
  userId = (await user.json()).data.user.id
  songTitle = `E2E Proposed ${Date.now()}`
  const song = await request.post('/api/songs', {
    data: {
      title: songTitle,
      slides: [
        { content: '<p>Opening line</p>', sortOrder: 0 },
        { content: '<p>Line to propose</p>', sortOrder: 1 },
      ],
    },
  })
  expect(song.ok()).toBe(true)
  songId = (await song.json()).data.id
})

test.afterAll(async ({ request }) => {
  await dismissWaiting(request)
  await request.post('/api/presentation/clear-temporary')
  await request.delete(`/api/users/${userId}`)
  await request.delete(`/api/songs/${songId}`)
})

/** The worship team's phone, signed in, in English. */
async function worshipPhone(browser: Browser) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 360, height: 780 },
    hasTouch: true,
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok()).toBe(true)
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  return { context, page }
}

/** Proposes what the open dialog holds, with `note`. */
async function sendProposal(page: Page, note?: string) {
  const dialog = page.getByTestId('propose-dialog')
  await expect(dialog).toBeVisible()
  if (note) await dialog.getByTestId('propose-note').fill(note)
  await dialog.getByRole('button', { name: 'Propose', exact: true }).click()
  await expect(page.getByText('Sent to the control room')).toBeVisible()
  await expect(dialog).toBeHidden()
}

async function liveSong(request: APIRequestContext) {
  const { data } = await (await request.get('/api/presentation/state')).json()
  const content = data.temporaryContent
  return content?.type === 'song'
    ? { songId: content.data.songId, slide: content.data.currentSlideIndex }
    : null
}

/** The proposer's own list: the Propuneri tab of the phone's songs list. */
async function myProposals(page: Page) {
  await page.goto('/songs')
  await page.getByTestId('workspace-tab-proposals').click()
  return page.getByTestId('proposals-panel')
}

test('a slide and a passage proposed from a phone are presented, dismissed, withdrawn or queued; Propuneri and Propose show only where they belong', async ({
  browser,
  page: operator,
  request,
}) => {
  // Five flows in one test, each with the usual 30 s.
  test.setTimeout(5 * 30_000)
  await setAppLanguage(operator, 'en')
  const { context, page } = await worshipPhone(browser)
  try {
    await test.step('a slide and a passage proposed from a phone; the operator presents one and dismisses the other', async () => {
      // A song's slide, from its menu (a long press on a phone).
      await page.goto(`/songs/${songId}`)
      await page.getByTestId('song-slide-1').click({ button: 'right' })
      await page.getByTestId('menu-propose').click()
      await expect(page.getByTestId('propose-dialog')).toContainText(
        `${songTitle} · slide 2`,
      )
      await sendProposal(page, 'For after the sermon')

      // A passage, from a verse's menu, up to verse 3.
      await page.goto('/bible')
      await page
        .getByRole('button', { name: 'Geneza', exact: true })
        .first()
        .click()
      await page.getByRole('button', { name: '1', exact: true }).first().click()
      const verse = page.locator('[data-verse="1"]').first()
      await expect(verse).toBeVisible({ timeout: 15000 })
      await verse.click({ button: 'right' })
      await page.getByTestId('menu-propose').click()
      await selectOption(page.getByTestId('propose-until-verse'), '3')
      await expect(page.getByTestId('propose-dialog')).toContainText('1:1-3')
      await sendProposal(page)

      // The proposer's tab says how many of theirs wait.
      await page.goto('/songs')
      await expect(page.getByTestId('proposals-tab-count')).toHaveText('2')

      // Beside Marcaje on the PC's Bible page: two wait.
      await operator.goto('/bible')
      const biblePanel = operator.getByTestId('proposals-panel')
      await expect(biblePanel.getByTestId('proposals-count')).toHaveText('2')
      await expect(biblePanel.getByTestId('incoming-proposal')).toHaveCount(2)

      // The songs page: the same two, beside Marcaje.
      await operator.goto('/songs')
      await expect(operator.getByTestId('proposals-count')).toHaveText('2')
      const incoming = operator
        .getByTestId('proposals-panel')
        .getByTestId('incoming-proposal')
      await expect(incoming).toHaveCount(2)
      const slideRow = incoming.filter({ hasText: songTitle })
      await expect(slideRow).toContainText('For after the sermon')
      await expect(slideRow).toContainText('Line to propose')
      await slideRow.getByTestId('proposal-present').click()
      await expect.poll(() => liveSong(request)).toEqual({ songId, slide: 1 })
      await expect(slideRow).toHaveCount(0)
      await incoming
        .filter({ hasText: '1:1-3' })
        .getByTestId('proposal-dismiss')
        .click()
      await expect(incoming).toHaveCount(0)
      await expect(operator.getByTestId('proposals-count')).toBeHidden()
      await expect(operator.getByTestId('proposals-empty')).toContainText(
        'No proposals yet.',
      )

      // The proposer sees both answers, live.
      const panel = await myProposals(page)
      await expect(
        panel.getByTestId('my-proposal').filter({ hasText: songTitle }),
      ).toHaveAttribute('data-state', 'presented')
      await expect(
        panel.getByTestId('my-proposal').filter({ hasText: '1:1-3' }),
      ).toHaveAttribute('data-state', 'dismissed')
    })

    await test.step('a proposal still waiting can be withdrawn', async () => {
      await page.goto(`/songs/${songId}`)
      await page.getByTestId('propose-button').click()
      await sendProposal(page)

      const panel = await myProposals(page)
      await expect(page.getByTestId('proposals-tab-count')).toHaveText('1')
      const waiting = panel.locator(
        '[data-testid="my-proposal"][data-state="waiting"]',
      )
      await expect(waiting).toHaveCount(1)
      await waiting.getByTestId('proposal-withdraw').click()
      await expect(waiting).toHaveCount(0)
      await expect(page.getByTestId('proposals-tab-count')).toBeHidden()
    })

    await test.step('added to the queue, a proposal lands right after the live step', async () => {
      const around: number[] = []
      for (const name of ['before', 'after']) {
        const song = await request.post('/api/songs', {
          data: {
            title: `E2E Queue ${name} ${Date.now()}`,
            slides: [{ content: `<p>${name}</p>`, sortOrder: 0 }],
          },
        })
        around.push((await song.json()).data.id)
      }
      try {
        // The queue runs: its first song is on the screens.
        const queueId = await setQueue(request, around)
        const live = await request.post('/api/presentation/temporary-song', {
          data: {
            songId: around[0],
            slideIndex: 0,
            scheduleId: queueId,
            scheduleItemIndex: 0,
          },
        })
        expect(live.ok()).toBe(true)
        const sent = await context.request.post('/api/proposals', {
          data: { target: { kind: 'song', songId } },
        })
        expect(sent.status()).toBe(201)

        await operator.goto('/songs')
        const row = operator
          .getByTestId('incoming-proposal')
          .filter({ hasText: songTitle })
        await expect(row.getByTestId('proposal-queue')).toHaveText(
          'Add to the queue',
        )
        await row.getByTestId('proposal-queue').click()
        await expect(row).toHaveCount(0)
        await expect
          .poll(async () => (await queueSongs(request)).songIds)
          .toEqual([around[0], songId, around[1]])

        // The proposer sees it was added for later.
        const panel = await myProposals(page)
        await expect(
          panel.locator('[data-testid="my-proposal"][data-state="queued"]'),
        ).toContainText('Added for later')
      } finally {
        await setQueue(request, [])
        for (const id of around) await request.delete(`/api/songs/${id}`)
      }
    })

    await test.step('Propuneri is a section, not a header button, and not in the control room', async () => {
      for (const path of [`/songs/${songId}`, '/bible', '/songs']) {
        await operator.goto(path)
        await expect(operator.getByTestId('proposals-panel')).toBeVisible()
        await expect(operator.getByTestId('proposals-button')).toHaveCount(0)
      }
      // The control room keeps only its queue: proposals come in Messages.
      await operator.goto('/present')
      await expect(operator.getByTestId('control-room-queue')).toBeVisible()
      await expect(operator.getByTestId('proposals-panel')).toHaveCount(0)

      // Hidden, its button in the bar brings it back; the device keeps it so.
      await operator.goto('/bible')
      const panel = operator.getByTestId('proposals-panel')
      await panel.getByTestId('proposals-hide').click()
      await expect(panel).toHaveCount(0)
      await operator.reload()
      const inBar = operator.getByTestId('workspace-section-proposals')
      await expect(inBar).toHaveAttribute('aria-pressed', 'false')
      await expect(panel).toHaveCount(0)
      await inBar.click()
      await expect(panel.getByTestId('proposals-list')).toBeVisible()

      // On a phone it is a tab of the songs list and of the Bible, next to
      // Marcaje, listing the proposer's own of the day; the song page keeps
      // its Propose button.
      for (const path of ['/songs', '/bible']) {
        await page.goto(path)
        await expect(page.getByTestId('workspace-tab-bookmarks')).toBeVisible()
        await page.getByTestId('workspace-tab-proposals').click()
        await expect(
          page
            .getByTestId('proposals-panel')
            .getByTestId('my-proposal')
            .first(),
        ).toBeVisible()
      }
      await page.goto(`/songs/${songId}`)
      await expect(page.getByTestId('propose-button')).toBeVisible()
      await expect(page.getByTestId('proposals-button')).toHaveCount(0)
    })

    await test.step('Propose is the proposer’s big main action; the operator never sees it', async () => {
      // On a phone, a filled primary square at the end of the top bar: its
      // icon shown, its word spoken, a full 44 px touch target around it.
      await page.goto(`/songs/${songId}`)
      const propose = page.getByTestId('propose-button')
      await expect(propose).toBeVisible({ timeout: 15000 })
      await expect(propose).toHaveAccessibleName('Propose')
      await expect(propose).toHaveClass(/bg-primary/)
      const missed = await propose.evaluate((button) => {
        const { x, y, width, height } = button.getBoundingClientRect()
        const corners = [-21, 21].flatMap((dx) =>
          [-21, 21].map((dy) => [dx, dy]),
        )
        return corners.filter(([dx, dy]) => {
          const at = [x + width / 2 + dx, y + height / 2 + dy] as const
          return !button.contains(document.elementFromPoint(...at))
        })
      })
      expect(missed, 'taps 44 px around its middle that miss it').toEqual([])
      const box = await propose.boundingBox()
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360)
      await propose.click()
      await expect(page.getByTestId('propose-dialog')).toContainText(songTitle)
      await sendProposal(page)

      // On a computer, a big primary button by the title: the song just
      // sent waits for the control room, so it can't go twice.
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/songs/${songId}`)
      await expect(propose).toBeVisible({ timeout: 15000 })
      const wide = await propose.boundingBox()
      expect(wide?.height ?? 0).toBeGreaterThanOrEqual(48)
      await expect(propose).toHaveText('Proposed')
      await expect(propose).toBeDisabled()

      // The operator keeps today’s header, with no Propose in it.
      await operator.goto(`/songs/${songId}`)
      await expect(operator.getByTestId('song-edit')).toBeVisible({
        timeout: 15000,
      })
      await expect(operator.getByTestId('propose-button')).toHaveCount(0)
    })
  } finally {
    await context.close()
  }
})
