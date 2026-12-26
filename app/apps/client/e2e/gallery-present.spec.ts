import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  deleteUploadedMedia,
  PNG,
  uploadMedia,
} from './helpers/background-media'

/**
 * A gallery file goes on the screens on its own: the card's present button, a
 * double-click on the card or the preview's Present button. An image shows
 * full screen (temporary content `image`), a video plays (`video`); the card
 * on the screens is marked live, and Hide (Esc) takes it off.
 */

async function presentationState(request: APIRequestContext) {
  const res = await request.get('/api/presentation/state')
  return (await res.json()).data
}

function galleryItem(page: Page, id: string) {
  return page.locator(`[data-testid="gallery-item"][data-media-id="${id}"]`)
}

async function openGallery(page: Page) {
  await page.goto('/gallery')
  await expect(page.getByTestId('gallery-page')).toBeVisible({
    timeout: 15000,
  })
}

test.describe('Present from the gallery', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await deleteUploadedMedia(request)
  })

  test("a card's present button shows the image full screen, fit on black, and marks the card live; Esc hides it", async ({
    page,
    request,
  }) => {
    const image = await uploadMedia(request, PNG, 'image/png', 'present.png')
    await openGallery(page)
    const card = galleryItem(page, image.id)
    await expect(card).not.toHaveAttribute('data-live')

    await card.hover()
    const present = card.getByTestId('gallery-item-present')
    // There at once: a fade on every card passing under the mouse made the
    // list scroll at a third of its speed.
    await expect(present).toHaveCSS('opacity', '1')
    await expect(present).not.toHaveCSS('transition-property', /opacity/)
    await present.click()

    await expect
      .poll(async () => presentationState(request))
      .toMatchObject({
        isHidden: false,
        isPresenting: true,
        temporaryContent: {
          type: 'image',
          data: { mediaId: image.id, url: image.url },
        },
      })
    await expect(card).toHaveAttribute('data-live', 'true')
    // No preview opened by the button.
    await expect(page.getByTestId('gallery-preview-modal')).toBeHidden()

    // The projection draws it fit on black.
    const { data: screens } = await (await request.get('/api/screens')).json()
    const projection = await page.context().newPage()
    await projection.goto(`/screen/${screens[0].id}`)
    const shown = projection.getByTestId('screen-image')
    await expect(shown).toBeVisible({ timeout: 15000 })
    await expect(shown).toHaveAttribute('src', new RegExp(`${image.url}$`))
    await expect(shown).toHaveCSS('object-fit', 'contain')
    await expect(shown).toHaveCSS('background-color', 'rgb(0, 0, 0)')

    // Next does nothing special for a single image: it stays up.
    await page.bringToFront()
    await page.keyboard.press('ArrowRight')
    await expect(card).toHaveAttribute('data-live', 'true')
    expect((await presentationState(request)).temporaryContent).toMatchObject({
      type: 'image',
      data: { mediaId: image.id },
    })

    await page.keyboard.press('Escape')
    await expect
      .poll(async () => (await presentationState(request)).isHidden)
      .toBe(true)
    await expect(card).not.toHaveAttribute('data-live')
    await expect(shown).toHaveCount(0)
  })
})
