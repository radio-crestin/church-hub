import { expect, type Locator, type Page, test } from '@playwright/test'

/**
 * The sidebar's Feedback button: pressing it takes a picture of the page,
 * which can be drawn on and annotated; a message and an email are optional,
 * then Send. What the app sends is caught here, so nothing leaves the
 * machine (the way out: backend-endpoint.api.spec.ts; the hub's side:
 * churchhub-backend/test/feedback.test.ts).
 */

const EMAIL = 'e2e-feedback@example.com'
const PHONE = { width: 390, height: 844 }

interface SentFeedback {
  message: string
  pictureNotes: string[]
  picture?: string
  email?: string
  route: string
  viewport: string
}

/** Stands in for the app server's answer and records what the app sends. */
async function catchFeedback(
  page: Page,
  answer: { status: number; json: object } = {
    status: 201,
    json: { received: true },
  },
): Promise<SentFeedback[]> {
  const sent: SentFeedback[] = []
  await page.route('**/api/feedback', async (route) => {
    sent.push(route.request().postDataJSON() as SentFeedback)
    await route.fulfill(answer)
  })
  return sent
}

async function openFeedback(page: Page) {
  await page.getByTestId('sidebar-feedback').click()
  const dialog = page.getByTestId('feedback-dialog')
  await expect(dialog.getByTestId('feedback-canvas')).toBeVisible({
    timeout: 20_000,
  })
  return dialog
}

async function openSongs(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/songs')
  await expect(page.getByTestId('sidebar-feedback')).toBeVisible()
  // What a screenshot shows from here on is the page alone.
  await expect(page.locator('#loading-screen')).toHaveCount(0)
}

async function openPhoneMenu(page: Page) {
  await page.setViewportSize(PHONE)
  await page.goto('/songs')
  await page.getByTestId('phone-menu-button').click()
  await expect(page.getByTestId('sidebar-feedback')).toBeInViewport()
}

async function canvasBox(dialog: Locator) {
  const box = await dialog.getByTestId('feedback-canvas').boundingBox()
  if (!box) throw new Error('The picture has no box')
  return box
}

/** Drags across the picture, from its (10%, 10%) to its (40%, 30%). */
async function draw(page: Page, dialog: Locator) {
  const { x, y, width, height } = await canvasBox(dialog)
  await page.mouse.move(x + width * 0.1, y + height * 0.1)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.4, y + height * 0.3, { steps: 5 })
  await page.mouse.up()
}

async function addNote(page: Page, dialog: Locator, text: string, at = 0.4) {
  await dialog.getByTestId('feedback-tool-note').click()
  const { x, y, width, height } = await canvasBox(dialog)
  await page.mouse.click(x + width * at, y + height * at)
  const input = dialog.getByTestId('feedback-note-input')
  await input.fill(text)
  await input.press('Enter')
  await expect(input).toHaveCount(0)
}

const pictureOf = (dialog: Locator) =>
  dialog
    .getByTestId('feedback-canvas')
    .evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL())

const screenOf = async (page: Page) =>
  `data:image/png;base64,${(await page.screenshot()).toString('base64')}`

/** Mean colour difference (0-255) of two pictures, both drawn 160 wide. */
function difference(page: Page, first: string, second: string) {
  return page.evaluate(
    async (urls) => {
      const [a, b] = await Promise.all(
        urls.map(async (url) => {
          const image = new Image()
          image.src = url
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = 160
          canvas.height = Math.round((160 * image.height) / image.width)
          const context = canvas.getContext('2d') as CanvasRenderingContext2D
          context.imageSmoothingQuality = 'high'
          context.drawImage(image, 0, 0, canvas.width, canvas.height)
          return context.getImageData(0, 0, canvas.width, canvas.height).data
        }),
      )
      if (a.length !== b.length) throw new Error('Different shapes')
      return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length
    },
    [first, second],
  )
}

test.describe('Feedback', () => {
  test('the picture shows the page as it is, and goes out with the drawing, the notes and the message', async ({
    page,
  }) => {
    const sent = await catchFeedback(page)
    await openSongs(page)
    await expect(page.getByTestId('sidebar-feedback')).toContainText('Feedback')
    await page.mouse.move(640, 5)
    const screen = await screenOf(page)

    const dialog = await openFeedback(page)
    const clean = await pictureOf(dialog)
    expect(await difference(page, clean, screen)).toBeLessThan(4)
    await expect(dialog.getByTestId('feedback-notes')).toBeFocused()
    // Send needs no scrolling, and says who will read it.
    await expect(dialog.getByTestId('feedback-submit')).toBeInViewport()

    await draw(page, dialog)
    expect(await pictureOf(dialog)).not.toBe(clean)
    await addNote(page, dialog, 'Bigger font here')
    await addNote(page, dialog, 'And a dark theme', 0.7)
    const marked = await pictureOf(dialog)
    await dialog.getByTestId('feedback-notes').fill(' The list is too small ')
    await dialog.getByTestId('feedback-submit').click()

    await expect(dialog.getByTestId('feedback-success')).toBeVisible()
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      message: 'The list is too small',
      pictureNotes: ['Bigger font here', 'And a dark theme'],
      picture: expect.stringMatching(/^data:image\/jpeg;base64,/),
      route: '/songs',
      viewport: '1280x800',
    })
    // What arrives is the marked-up picture, not the clean one.
    const arrived = sent[0].picture as string
    expect(await difference(page, arrived, marked)).toBeLessThan(
      await difference(page, arrived, clean),
    )
    expect(sent[0].email).toBeUndefined()
    await dialog.getByTestId('feedback-done').click()
    await expect(dialog).toHaveCount(0)
  })

  test('pressed while the start-up screen still fades out, the picture shows the page in its place', async ({
    page,
  }) => {
    await catchFeedback(page)
    await openSongs(page)
    await page.mouse.move(640, 5)
    const screen = await screenOf(page)
    // It fades out over the page again, and is gone once the picture reaches
    // the app behind it.
    await page.evaluate(async () => {
      const html = await (await fetch('/')).text()
      const start = new DOMParser()
        .parseFromString(html, 'text/html')
        .querySelector<HTMLElement>('#loading-screen')
      const app = document.querySelector<HTMLElement>('#app')
      if (!start || !app) throw new Error('No start-up screen, or no app')
      start.style.opacity = '0'
      start.style.pointerEvents = 'none'
      document.body.prepend(start)
      const measure = app.getBoundingClientRect.bind(app)
      app.getBoundingClientRect = () => {
        start.remove()
        return measure()
      }
    })

    const dialog = await openFeedback(page)
    await expect(page.locator('#loading-screen')).toHaveCount(0)
    expect(
      await difference(page, await pictureOf(dialog), screen),
    ).toBeLessThan(4)
  })

  test('the button is there with the sidebar collapsed, and never on a projector window', async ({
    page,
  }) => {
    await catchFeedback(page)
    await openSongs(page)
    await page.getByTestId('sidebar-collapse-toggle').click()
    const button = page.getByTestId('sidebar-feedback')
    await expect(button).toHaveAccessibleName('Feedback')
    await expect(button.getByText('Feedback')).toBeHidden()
    await openFeedback(page)
    await page.keyboard.press('Escape')
    await page.getByTestId('sidebar-collapse-toggle').click()

    await page.goto('/screen/1')
    await expect(page.getByTestId('sidebar-feedback')).toHaveCount(0)
  })

  test('on a phone the picture is of the page, not of the open menu, and fills the width', async ({
    page,
  }) => {
    await catchFeedback(page)
    await openPhoneMenu(page)
    const menu = await screenOf(page)

    const dialog = await openFeedback(page)
    const picture = await pictureOf(dialog)
    const form = await dialog.getByTestId('feedback-notes').boundingBox()
    const canvas = await canvasBox(dialog)
    expect(canvas.width).toBeGreaterThanOrEqual((form?.width ?? 0) - 1)
    expect(canvas.height).toBeGreaterThan(canvas.width)
    await expect(dialog.getByTestId('feedback-submit')).toBeInViewport()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.getByTestId('main-sidebar')).not.toBeInViewport()
    const closed = await screenOf(page)
    const toPage = await difference(page, picture, closed)
    expect(toPage).toBeLessThan(4)
    expect(toPage).toBeLessThan((await difference(page, picture, menu)) / 2)
  })

  test('each tool draws in the chosen colour; Undo and Escape take back the last thing only', async ({
    page,
  }) => {
    const sent = await catchFeedback(page)
    await openSongs(page)
    const dialog = await openFeedback(page)
    const undo = dialog.getByTestId('feedback-undo')

    await dialog.getByTestId('feedback-color-3b82f6').click()
    for (const tool of ['pen', 'highlighter', 'rect', 'ellipse', 'arrow']) {
      const before = await pictureOf(dialog)
      await expect(undo).toBeDisabled()
      await dialog.getByTestId(`feedback-tool-${tool}`).click()
      await draw(page, dialog)
      expect(await pictureOf(dialog), tool).not.toBe(before)
      await undo.click()
      expect(await pictureOf(dialog), tool).toBe(before)
    }
    // The rectangle's right side, blue.
    await dialog.getByTestId('feedback-tool-rect').click()
    await draw(page, dialog)
    const [red, , blue] = await dialog
      .getByTestId('feedback-canvas')
      .evaluate((element) => {
        const canvas = element as HTMLCanvasElement
        const x = Math.round(canvas.width * 0.4)
        const y = Math.round(canvas.height * 0.2)
        return [
          ...(canvas.getContext('2d')?.getImageData(x, y, 1, 1).data ?? []),
        ]
      })
    expect(blue).toBeGreaterThan(200)
    expect(red).toBeLessThan(120)

    await addNote(page, dialog, 'Kept')
    await dialog.getByTestId('feedback-tool-note').click()
    const { x, y } = await canvasBox(dialog)
    await page.mouse.click(x + 50, y + 50)
    await dialog.getByTestId('feedback-note-input').fill('Not this one')
    await page.keyboard.press('Escape')
    await expect(dialog.getByTestId('feedback-note-input')).toHaveCount(0)
    await dialog.getByTestId('feedback-submit').click()
    await expect(dialog.getByTestId('feedback-success')).toBeVisible()
    expect(sent[0].pictureNotes).toEqual(['Kept'])
  })

  test('without the picture a message is needed, and an email that is typed must be one; it is remembered', async ({
    page,
  }) => {
    const sent = await catchFeedback(page)
    await openSongs(page)
    let dialog = await openFeedback(page)
    const submit = dialog.getByTestId('feedback-submit')
    const hint = dialog.getByTestId('feedback-missing-hint')

    await dialog.getByTestId('feedback-include-screenshot').click()
    await expect(submit).toBeDisabled()
    await expect(hint).toContainText(/message|mesaj/)
    await dialog.getByTestId('feedback-notes').fill('Text only')
    await dialog.getByTestId('feedback-email').fill('not-an-email')
    await expect(submit).toBeDisabled()
    await expect(hint).toContainText(/email|e-mail/)
    await dialog.getByTestId('feedback-email').fill(EMAIL)
    await submit.click()
    await expect(dialog.getByTestId('feedback-success')).toBeVisible()
    expect(sent[0]).toMatchObject({ message: 'Text only', email: EMAIL })
    expect(sent[0].picture).toBeUndefined()

    await page.reload()
    dialog = await openFeedback(page)
    await expect(dialog.getByTestId('feedback-email')).toHaveValue(EMAIL)
  })

  test('the picture can be retaken on another page or of another screen, and the message stays', async ({
    page,
  }) => {
    const sent = await catchFeedback(page)
    // The real picker is the system's: a picture stands in for "another screen".
    await page.addInitScript(() => {
      navigator.mediaDevices.getDisplayMedia = async () => {
        const canvas = document.createElement('canvas')
        canvas.width = 640
        canvas.height = 360
        canvas.getContext('2d')?.fillRect(0, 0, 640, 360)
        return canvas.captureStream(5)
      }
    })
    await openSongs(page)
    const dialog = await openFeedback(page)
    const undo = dialog.getByTestId('feedback-undo')
    await draw(page, dialog)
    await dialog.getByTestId('feedback-notes').fill('Seen in the settings')

    // Changing one's mind keeps the picture and the drawing.
    await dialog.getByTestId('feedback-retake').click()
    await expect(dialog).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(undo).toBeEnabled()

    await dialog.getByTestId('feedback-retake').click()
    await page.getByTestId('feedback-capture-display').click()
    await expect(dialog.getByTestId('feedback-canvas')).toHaveJSProperty(
      'width',
      640,
    )

    await dialog.getByTestId('feedback-retake').click()
    await page.getByTestId('sidebar-link-settings').click()
    await expect(page).toHaveURL(/\/settings/)
    await page.getByTestId('feedback-take').click()
    await expect(dialog.getByTestId('feedback-canvas')).toHaveJSProperty(
      'width',
      1280,
    )
    await expect(undo).toBeDisabled()
    await dialog.getByTestId('feedback-submit').click()
    await expect(dialog.getByTestId('feedback-success')).toBeVisible()
    expect(sent[0].message).toBe('Seen in the settings')
    expect(sent[0].route).toMatch(/^\/settings/)
  })

  for (const { name, status, answer, says } of [
    {
      name: 'the hub cannot be reached',
      status: 503,
      answer: { error: 'service_unreachable' },
      says: /internet/,
    },
    {
      name: 'this network sent too much',
      status: 429,
      answer: { error: 'Too many requests', code: 'rate_limited' },
      says: /later|târziu/,
    },
  ]) {
    test(`when ${name}, it says so and keeps what was written`, async ({
      page,
    }) => {
      await catchFeedback(page, { status, json: answer })
      await openSongs(page)
      const dialog = await openFeedback(page)
      await draw(page, dialog)
      await dialog.getByTestId('feedback-notes').fill('Still here')
      await dialog.getByTestId('feedback-submit').click()
      await expect(dialog.getByTestId('feedback-error')).toContainText(says)
      await expect(dialog.getByTestId('feedback-notes')).toHaveValue(
        'Still here',
      )
      await expect(dialog.getByTestId('feedback-undo')).toBeEnabled()
      await expect(dialog.getByTestId('feedback-submit')).toBeEnabled()
    })
  }
})
