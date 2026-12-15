import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * On a computer the sidebar's right edge drags to set its width, between
 * 224 and 400 px; dragged under 150 px it collapses to its icons. The device
 * keeps the width across reloads, a double click on the edge resets it, and
 * the edge takes focus and moves with the arrow keys. No text gets selected
 * while it drags. A phone has no edge to drag.
 */

const sidebarOf = (page: Page) => page.getByTestId('main-sidebar')
const handleOf = (page: Page) => page.getByTestId('sidebar-resize-handle')

const widthOf = async (page: Page) =>
  Math.round((await sidebarOf(page).boundingBox())?.width ?? 0)

/** Drags the edge to `x` px from the window's left (the sidebar's left). */
async function dragEdgeTo(page: Page, x: number) {
  const box = await handleOf(page).boundingBox()
  if (!box) throw new Error('no resize handle')
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 8 })
  await page.mouse.up()
}

test.describe('Resizing the sidebar on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/songs')
    await page.evaluate(() => {
      localStorage.removeItem('sidebar-width')
      localStorage.setItem('sidebar-collapsed', 'false')
    })
    await page.reload()
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'false')
  })

  test('drags, keeps the width after a reload and resets on a double click', async ({
    page,
  }) => {
    const fitted = await widthOf(page)
    const handle = handleOf(page)
    await expect(handle).toHaveAttribute('role', 'separator')
    await expect(handle).toHaveAccessibleName('Lățimea barei laterale')
    await expect(handle).toHaveCSS('cursor', 'col-resize')

    await dragEdgeTo(page, 360)
    await expect.poll(() => widthOf(page)).toBe(360)
    await expect(handle).toHaveAttribute('aria-valuenow', '360')
    // Dragging selected no text on the way.
    expect(
      await page.evaluate(() => window.getSelection()?.toString() ?? ''),
    ).toBe('')

    // Past the widest it stops at 400.
    await dragEdgeTo(page, 700)
    await expect.poll(() => widthOf(page)).toBe(400)

    await page.reload()
    await expect.poll(() => widthOf(page)).toBe(400)

    // A double click goes back to the width that fits its names.
    await handleOf(page).dblclick()
    await expect.poll(() => widthOf(page)).toBe(fitted)
    await page.reload()
    await expect.poll(() => widthOf(page)).toBe(fitted)
  })

  test('collapses when dragged under its narrowest, and drags back open', async ({
    page,
  }) => {
    await dragEdgeTo(page, 100)
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'true')
    await page.reload()
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'true')

    await dragEdgeTo(page, 300)
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'false')
    await expect.poll(() => widthOf(page)).toBe(300)

    // Dragged between collapsing and the narrowest, it holds the narrowest.
    await dragEdgeTo(page, 180)
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'false')
    await expect.poll(() => widthOf(page)).toBe(224)
  })

  test('the arrow keys move the focused edge', async ({ page }) => {
    await dragEdgeTo(page, 300)
    await expect.poll(() => widthOf(page)).toBe(300)
    const handle = handleOf(page)
    await handle.focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => widthOf(page)).toBe(316)
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => widthOf(page)).toBe(284)

    // Under the narrowest it collapses; ArrowRight opens it again.
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft')
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'true')
    await handle.focus()
    await page.keyboard.press('ArrowRight')
    await expect(sidebarOf(page)).toHaveAttribute('data-collapsed', 'false')
    await expect.poll(() => widthOf(page)).toBe(224)
  })
})

test.describe('The sidebar on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('has no edge to drag', async ({ page }) => {
    await page.goto('/songs')
    await page.getByTestId('phone-menu-button').tap()
    await expect(sidebarOf(page)).toHaveAttribute('data-open', 'true')
    await expect(handleOf(page)).toBeHidden()
  })
})
