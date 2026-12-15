import fs from 'node:fs'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  type BackgroundMedia,
  deleteUploadedMedia,
  MEDIA_API,
  PNG,
  uploadMedia,
  WEBM_FIXTURE,
} from './helpers/background-media'

/**
 * A gallery file deleted while the screens show it comes off every screen
 * and the control room's preview alike: before, the projector kept the
 * picture it had loaded while the preview showed "image unavailable".
 */

async function presentationState(request: APIRequestContext) {
  const res = await request.get('/api/presentation/state')
  return (await res.json()).data
}

async function firstScreenId(request: APIRequestContext): Promise<number> {
  const { data: screens } = await (await request.get('/api/screens')).json()
  return screens[0].id
}

/** The projector and the control room, both showing what is live. */
async function openScreenAndPreview(
  page: Page,
  request: APIRequestContext,
): Promise<{ screen: Page; preview: Page }> {
  const screen = page
  await screen.goto(`/screen/${await firstScreenId(request)}`)
  const preview = await page.context().newPage()
  await preview.goto('/present')
  await expect(preview.getByTestId('live-preview')).toBeVisible({
    timeout: 15_000,
  })
  return { screen, preview }
}

async function expectNothingShown(view: Page, testId: string) {
  await expect(view.getByTestId(testId)).toHaveCount(0)
  await expect(view.getByTestId('media-unavailable')).toHaveCount(0)
}

async function deleteMedia(request: APIRequestContext, media: BackgroundMedia) {
  const deleted = await request.delete(`${MEDIA_API}/${media.id}`)
  expect(deleted.status()).toBe(200)
}

test.describe('Deleting the gallery file the screens show', () => {
  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await deleteUploadedMedia(request)
  })

  test('takes the image off the projector and the preview alike', async ({
    page,
    request,
  }) => {
    const image = await uploadMedia(request, PNG, 'image/png', 'live.png')
    const presented = await request.post('/api/presentation/temporary-image', {
      data: { mediaId: image.id },
    })
    expect(presented.status()).toBe(200)
    const { screen, preview } = await openScreenAndPreview(page, request)
    await expect(screen.getByTestId('screen-image')).toBeVisible({
      timeout: 15_000,
    })
    await expect(preview.getByTestId('screen-image')).toBeVisible()

    await deleteMedia(request, image)

    await expectNothingShown(screen, 'screen-image')
    await expectNothingShown(preview, 'screen-image')
    expect(await presentationState(request)).toMatchObject({
      temporaryContent: null,
      isHidden: true,
    })
  })

  test('takes a playing video off the projector and the preview alike', async ({
    page,
    request,
  }) => {
    const video = await uploadMedia(
      request,
      fs.readFileSync(WEBM_FIXTURE),
      'video/webm',
      'live.webm',
    )
    const presented = await request.post('/api/presentation/temporary-video', {
      data: { mediaId: video.id },
    })
    expect(presented.status()).toBe(200)
    const { screen, preview } = await openScreenAndPreview(page, request)
    await expect(screen.getByTestId('screen-video')).toHaveCount(1, {
      timeout: 15_000,
    })

    await deleteMedia(request, video)

    await expectNothingShown(screen, 'screen-video')
    await expectNothingShown(preview, 'screen-video')
    expect((await presentationState(request)).temporaryContent).toBeNull()
  })

  test('leaves the screens alone when another file is deleted', async ({
    page,
    request,
  }) => {
    const shown = await uploadMedia(request, PNG, 'image/png', 'shown.png')
    const other = await uploadMedia(
      request,
      Buffer.concat([PNG, Buffer.from('other')]),
      'image/png',
      'other.png',
    )
    await request.post('/api/presentation/temporary-image', {
      data: { mediaId: shown.id },
    })
    const { screen } = await openScreenAndPreview(page, request)
    await expect(screen.getByTestId('screen-image')).toBeVisible({
      timeout: 15_000,
    })

    await deleteMedia(request, other)

    await expect(screen.getByTestId('screen-image')).toBeVisible()
    expect((await presentationState(request)).temporaryContent).toMatchObject({
      type: 'image',
      data: { mediaId: shown.id },
    })
  })
})
