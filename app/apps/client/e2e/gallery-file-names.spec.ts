import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

import {
  JPEG_FIXTURE,
  listMedia,
  MEDIA_API,
  uploadMedia,
} from './helpers/background-media'

/**
 * A gallery file keeps the name it was uploaded with ("Botez 2026.jpg"):
 * its card shows it on one line, the whole name on hover, after a reload
 * and on another device. The name is cleaned of folders and control
 * characters. (Through the church's storage: web-app-gallery-storage.)
 */
const NAME = 'Botez 2026.jpg'

const cardNamed = (page: Page, name: string) =>
  page.getByTestId('gallery-item').filter({
    has: page.getByTestId('gallery-item-name').getByText(name, { exact: true }),
  })

async function openGallery(page: Page) {
  await page.goto('/gallery')
  await expect(page.getByTestId('gallery-page')).toBeVisible()
}

test('an upload keeps its name, after a reload and on another device; a name loses its folders and control characters', async ({
  page,
  browser,
  request,
}) => {
  await openGallery(page)
  await page.getByTestId('gallery-upload-input').setInputFiles({
    name: NAME,
    mimeType: 'image/jpeg',
    buffer: readFileSync(JPEG_FIXTURE),
  })
  const card = cardNamed(page, NAME)
  await expect(card).toHaveCount(1, { timeout: 15_000 })
  const id = (await card.getAttribute('data-media-id')) as string
  try {
    await expect(card.getByTestId('gallery-item-name')).toHaveAttribute(
      'data-tooltip',
      NAME,
    )

    await page.reload()
    await expect(cardNamed(page, NAME)).toHaveCount(1)

    const otherDevice = await browser.newContext()
    try {
      const other = await otherDevice.newPage()
      await openGallery(other)
      await expect(cardNamed(other, NAME)).toHaveCount(1)
    } finally {
      await otherDevice.close()
    }
  } finally {
    await request.delete(`${MEDIA_API}/${id}`)
  }

  // A name loses its folders and control characters; a file without one
  // shows none.
  const jpeg = readFileSync(JPEG_FIXTURE)
  const named = await uploadMedia(
    request,
    jpeg,
    'image/jpeg',
    'C:\\Poze\\Nuntă\u0007   2026.jpg',
  )
  const unnamed = await uploadMedia(request, jpeg, 'image/jpeg', ' ')
  try {
    expect(named.name).toBe('Nuntă 2026.jpg')
    expect(unnamed.name).toBeUndefined()
    const listed = await listMedia(request)
    expect(listed.find((item) => item.id === named.id)?.name).toBe(
      'Nuntă 2026.jpg',
    )
    expect(listed.find((item) => item.id === unnamed.id)?.name).toBeUndefined()
  } finally {
    await request.delete(`${MEDIA_API}/${named.id}`)
    await request.delete(`${MEDIA_API}/${unnamed.id}`)
  }
})
