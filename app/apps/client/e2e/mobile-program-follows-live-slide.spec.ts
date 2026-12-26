import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * On a phone the program's list grows with its rows and the page scrolls, so
 * following the projector means moving the page (CH-401: the list stayed put
 * and the live slide ran out of sight). The live step sits in the middle of
 * what one sees between the top bar and the bottom bar, or as near to it as
 * the ends of the page allow.
 */

const PHONE = { width: 390, height: 844 }
const LINES = ['rândul unu', 'rândul doi', 'rândul trei', 'rândul patru']

async function createSong(
  request: APIRequestContext,
  title: string,
  slideCount: number,
): Promise<number> {
  const res = await request.post('/api/songs', {
    data: {
      title,
      slides: Array.from({ length: slideCount }, (_, index) => ({
        content: LINES.map((line) => `<p>${line} ${index + 1}</p>`).join(''),
        sortOrder: index,
      })),
    },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data.id
}

async function createProgram(
  request: APIRequestContext,
  items: Record<string, unknown>[],
): Promise<number> {
  const schedule = await request.post('/api/schedules', {
    data: { title: `E2E Telefon urmărește ${Date.now()}` },
  })
  const scheduleId: number = (await schedule.json()).data.id
  for (const data of items) {
    const res = await request.post(`/api/schedules/${scheduleId}/items`, {
      data,
    })
    expect(res.status()).toBe(201)
  }
  return scheduleId
}

/** Four people's readings, each one a step. */
async function readings(request: APIRequestContext) {
  const translations = await request.get('/api/bible/translations')
  const translation = (await translations.json()).data[0]
  return {
    slideType: 'versete_tineri',
    verseteTineriEntries: ['Timeea', 'Tibi', 'Ana', 'Ion'].map(
      (personName, index) => ({
        personName,
        translationId: translation.id,
        bookCode: 'PSA',
        bookName: 'Psalmii',
        startChapter: 34,
        startVerse: index * 4 + 1,
        endChapter: 34,
        endVerse: index * 4 + 4,
      }),
    ),
  }
}

/** Where the live row sits, against the space between the two bars. */
async function liveRowPlace(page: Page, step: number) {
  const row = await page.getByTestId(`schedule-sub-item-${step}`).boundingBox()
  // What stays at the top while the page scrolls: the header, then this.
  const header = await page.getByTestId('workspace-pinned').boundingBox()
  const bar = await page.getByTestId('schedule-phone-controls').boundingBox()
  if (!row || !header || !bar) return null
  const { scrollTop, maxScroll } = await page
    .locator('[data-page-scroll]')
    .evaluate((area) => ({
      scrollTop: area.scrollTop,
      maxScroll: area.scrollHeight - area.clientHeight,
    }))
  const top = header.y + header.height
  return {
    offCentre: row.y + row.height / 2 - (top + bar.y) / 2,
    isVisible: row.y >= top - 1 && row.y + row.height <= bar.y + 1,
    atStart: scrollTop <= 1,
    atEnd: scrollTop >= maxScroll - 1,
  }
}

/** In the middle, or short of it only because the page ends there. */
async function expectCentred(page: Page, step: number) {
  await expect(page.getByTestId(`schedule-sub-item-${step}`)).toHaveClass(
    /ring-live/,
    { timeout: 10000 },
  )
  await expect
    .poll(
      async () => {
        const place = await liveRowPlace(page, step)
        if (!place?.isVisible) return 'out of sight'
        const { offCentre, atStart, atEnd } = place
        const isCentred =
          Math.abs(offCentre) <= 3 ||
          (offCentre < 0 && atStart) ||
          (offCentre > 0 && atEnd)
        return isCentred ? 'centred' : `off by ${Math.round(offCentre)}px`
      },
      { message: `step ${step}`, timeout: 5000 },
    )
    .toBe('centred')
}

const pageScrollTop = (page: Page) =>
  page.locator('[data-page-scroll]').evaluate((area) => area.scrollTop)

test.describe('On a phone the program follows the live step', () => {
  test.describe.configure({ mode: 'serial' })
  test.use({ viewport: PHONE, hasTouch: true })

  let songIds: number[] = []
  let scheduleId: number

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/schedules/${scheduleId}`).catch(() => {})
    for (const id of songIds) {
      await request.delete(`/api/songs/${id}`).catch(() => {})
    }
  })

  /** Song (6) → four readings → song (6): steps 0-5, 6-9, 10-15. */
  async function openLongProgram(page: Page, request: APIRequestContext) {
    const uniq = Date.now()
    songIds = [
      await createSong(request, `E2E Telefon A ${uniq}`, 6),
      await createSong(request, `E2E Telefon B ${uniq}`, 6),
    ]
    scheduleId = await createProgram(request, [
      { songId: songIds[0] },
      await readings(request),
      { songId: songIds[1] },
    ])
    await page.goto(`/schedules/${scheduleId}`)
    await page.getByTestId('schedule-item').first().getByText('E2E').click()
    await page.getByTestId('schedule-sub-item-0').click()
    await expectCentred(page, 0)
  }

  test('next and previous keep it in the middle, inside an item and into the next one', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    await openLongProgram(page, request)
    for (let step = 1; step < 16; step++) {
      await page.getByTestId('schedule-phone-next').click()
      await expectCentred(page, step)
    }
    // Back over both borders between items.
    for (let step = 14; step >= 4; step--) {
      await page.getByTestId('schedule-phone-prev').click()
      await expectCentred(page, step)
    }
  })

  test('a slide changed by someone else is followed; a scroll by hand is left alone until then', async ({
    page,
    request,
  }) => {
    await openLongProgram(page, request)
    const changedElsewhere = () =>
      request.post('/api/presentation/navigate-temporary', {
        data: { direction: 'next', requestTimestamp: Date.now() },
      })
    for (let step = 1; step <= 3; step++) {
      expect((await changedElsewhere()).ok()).toBeTruthy()
      await expectCentred(page, step)
    }

    // Taken over by hand while the page is still following the new slide.
    expect((await changedElsewhere()).ok()).toBeTruthy()
    await expect(page.getByTestId('schedule-sub-item-4')).toHaveClass(
      /ring-live/,
    )
    await page.mouse.move(PHONE.width / 2, PHONE.height / 2)
    // A scroll is many events: the first stops the page's own movement, whose
    // last frame may still land after it.
    await page.mouse.wheel(0, -3000)
    await page.mouse.wheel(0, -3000)
    await expect.poll(() => pageScrollTop(page)).toBe(0)
    // Longer than the page goes on settling on a slide: nothing to wait for.
    await page.waitForTimeout(1000)
    expect(await pageScrollTop(page)).toBe(0)

    expect((await changedElsewhere()).ok()).toBeTruthy()
    await expectCentred(page, 5)
  })

  test('a program that fits the screen stays where it is', async ({
    page,
    request,
  }) => {
    songIds = [await createSong(request, `E2E Telefon scurt ${Date.now()}`, 2)]
    scheduleId = await createProgram(request, [{ songId: songIds[0] }])
    await page.goto(`/schedules/${scheduleId}`)
    await page.getByTestId('schedule-item').first().getByText('E2E').click()
    await page.getByTestId('schedule-sub-item-0').click()
    await expectCentred(page, 0)
    await page.getByTestId('schedule-phone-next').click()
    await expectCentred(page, 1)
  })
})
