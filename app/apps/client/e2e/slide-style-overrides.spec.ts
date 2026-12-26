import { expect, test } from '@playwright/test'

/**
 * Per-slide text styling in the PowerPoint layout: the formatting bar above the
 * stage overrides the screen's default text style for one slide only, the
 * override is persisted with the slide, and the restore button drops it so the
 * slide follows the screen settings again. Styling a selection reaches the
 * projection.
 */
test.describe('Per-slide text styling', () => {
  test('applies, persists and restores a slide style override', async ({
    page,
    request,
  }) => {
    const title = `E2E Slide Style ${Date.now()}`
    const createResponse = await request.post('/api/songs', {
      data: {
        title,
        slides: [
          { content: 'First slide', sortOrder: 0 },
          { content: 'Second slide', sortOrder: 1 },
        ],
      },
    })
    expect(createResponse.status()).toBe(201)
    const { data: created } = await createResponse.json()

    const readOverride = async () => {
      const res = await request.get(`/api/songs/${created.id}`)
      const { data } = await res.json()
      return data.slides[0].styleOverrides
    }

    try {
      await page.addInitScript(() => {
        window.localStorage.setItem('song-editor-layout', 'powerpoint')
      })
      await page.goto(`/songs/${created.id}`)
      await page.waitForLoadState('networkidle')

      const stage = page.locator('[data-editing]')
      await expect(stage).toContainText('First slide', { timeout: 10000 })

      // The formatting bar belongs to the editor: it is absent until the
      // operator clicks the stage to start editing.
      const toolbar = page.getByTestId('slide-style-toolbar')
      await expect(toolbar).toHaveCount(0)
      await stage.click()
      await expect(toolbar).toBeVisible()

      // A brand new slide follows the screen settings — no override stored.
      expect(await readOverride()).toBeNull()

      // Resize the slide's text and make it bold, then align it to the start.
      // Shrinking rather than growing: whether the text can grow depends on
      // how much of the box the font already fills, which differs between
      // machines — A+ is disabled at the edge.
      const editable = page.getByTestId('slide-canvas-editable')
      const renderedFontSize = async () =>
        Number.parseFloat(
          await editable.evaluate((el) => getComputedStyle(el).fontSize),
        )
      const before = await renderedFontSize()

      await page.getByTestId('slide-style-font-decrease').click()
      // The size on screen actually changes — the scale is applied to the
      // fitted size, so it is not swallowed by the auto-fit ceiling.
      await expect
        .poll(renderedFontSize, { timeout: 5000 })
        .toBeLessThan(before)
      await page.getByTestId('slide-style-bold').click()
      await page.getByTestId('slide-style-align-left').click()

      // The autosave that persists slide edits persists the styling too.
      await expect
        .poll(readOverride, { timeout: 10000 })
        .toMatchObject({ bold: true, alignment: 'left' })

      const stored = await readOverride()
      expect(stored.fontScale).toBeLessThan(1)

      // The override survives a reload and the toolbar reflects it.
      await page.reload()
      await page.waitForLoadState('networkidle')
      await expect(page.locator('[data-editing]')).toContainText(
        'First slide',
        {
          timeout: 10000,
        },
      )
      await page.locator('[data-editing]').click()
      await expect(page.getByTestId('slide-style-bold')).toHaveAttribute(
        'aria-pressed',
        'true',
        { timeout: 10000 },
      )

      // Restore default drops the override entirely.
      await page.getByTestId('slide-style-reset').click()
      await expect.poll(readOverride, { timeout: 10000 }).toBeNull()
    } finally {
      await request.delete(`/api/songs/${created.id}`)
    }
  })

  test('styling a selection reaches the projection', async ({
    page,
    request,
  }) => {
    const title = `E2E Slide Style Live Range ${Date.now()}`
    const createResponse = await request.post('/api/songs', {
      data: { title, slides: [{ content: 'Slava Tie Doamne', sortOrder: 0 }] },
    })
    expect(createResponse.status()).toBe(201)
    const { data: created } = await createResponse.json()

    const liveRanges = async () => {
      const response = await request.get('/api/presentation/state')
      const { data } = await response.json()
      return (data.temporaryContent?.data?.slides?.[0]?.styleOverrides
        ?.ranges ?? []) as Array<{ fontScale?: number }>
    }

    try {
      await page.addInitScript(() => {
        window.localStorage.setItem('song-editor-layout', 'powerpoint')
      })
      await page.goto(`/songs/${created.id}`)
      await page.waitForLoadState('networkidle')

      await page.getByTestId('stage-present').click()
      await expect
        .poll(async () => (await liveRanges()).length, { timeout: 10000 })
        .toBe(0)

      // Open the projection the way a screen window does, then style a word.
      const screensResponse = await request.get('/api/screens')
      const { data: screens } = await screensResponse.json()
      const projection = await page.context().newPage()
      await projection.goto(`/screen/${screens[0].id}`)
      await projection.waitForLoadState('networkidle')

      await page.bringToFront()
      await page.locator('[data-editing]').click()
      const editable = page.getByTestId('slide-canvas-editable')
      await editable.evaluate(async (el) => {
        const textNode = el.firstChild
        if (!textNode) throw new Error('editor has no text')
        const range = document.createRange()
        range.setStart(textNode, 0)
        range.setEnd(textNode, 5)
        // The toolbar reads the selection when the browser tells of it.
        const told = new Promise((resolve) =>
          document.addEventListener('selectionchange', resolve, { once: true }),
        )
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
        await told
        await new Promise((resolve) => requestAnimationFrame(resolve))
      })
      await page.getByTestId('slide-style-font-decrease').click()

      // The live snapshot carries the run, and the already-open projection
      // picks it up without being reloaded.
      await expect
        .poll(async () => (await liveRanges())[0]?.fontScale ?? 1, {
          timeout: 10000,
        })
        .toBeLessThan(1)
      await expect
        .poll(async () => projection.locator('body').innerHTML(), {
          timeout: 10000,
        })
        .toContain('slide-style-0-5')
      await projection.close()
    } finally {
      await request.post('/api/presentation/clear-temporary').catch(() => {})
      await request.delete(`/api/songs/${created.id}`)
    }
  })
})
