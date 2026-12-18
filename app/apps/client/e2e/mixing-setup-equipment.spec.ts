import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { englishWordsIn } from './helpers/english-words'

/**
 * Settings › Equipment (CH-291): a library mic opens with its response chart,
 * pickup pattern, starting EQ and the datasheet it was read from; a
 * measurement mic added here takes a calibration pasted as text, then goes.
 */

const RUN = `${Date.now()}`

/** A REW/miniDSP per-unit file: a Sens Factor header, the serial, 9 rows. */
const UMIK_CAL = [
  '"Sens Factor =-1.378dB, AGain =18dB, SERNO: 7023456"',
  ...[
    [10, -3.2],
    [20, -1.1],
    [50, -0.3],
    [100, 0],
    [1000, 0],
    [5000, 0.6],
    [10000, 1.4],
    [15000, 2.2],
    [20000, 3],
  ].map(([hz, db]) => `${hz}\t${db}`),
].join('\n')

test.describe('Mixing setup: equipment', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test('a library mic shows its response, pattern, EQ and source', async ({
    page,
  }) => {
    await page.goto('/mixing?view=settings&section=equipment')
    await page.getByTestId('mixing-equipment-filter-stage').click()
    await page.getByTestId('mixing-equipment-list-row-shure-sm58').click()

    const detail = page.getByTestId('mixing-equipment-detail')
    await expect(detail).toContainText('Shure SM58')
    const chart = detail.getByTestId('mixing-equipment-response')
    await expect(chart).toBeVisible()
    await expect(chart.locator('path')).toHaveAttribute('d', /^M/)
    await expect(detail).toContainText('Presence peak')
    await expect(detail.getByTestId('mixing-equipment-polar')).toBeVisible()
    await expect(detail).toContainText('Cardioid')
    await expect(
      detail.getByTestId('mixing-equipment-compensation'),
    ).toBeVisible()
    await expect(detail.getByTestId('mixing-equipment-sources')).toContainText(
      'Curve: ',
    )
    // A library model can't be removed.
    await expect(detail.getByTestId('mixing-equipment-remove')).toHaveCount(0)
  })

  test('a calibration pasted as text goes into a mic added here', async ({
    page,
  }) => {
    const name = `E2E UMIK ${RUN}`
    await page.goto('/mixing?view=settings&section=equipment')
    await page.getByTestId('mixing-equipment-add').click()
    await page.getByTestId('mixing-equipment-add-name').fill(name)
    await page
      .getByTestId('mixing-equipment-add-purpose')
      .selectOption('measurement')
    await page.getByTestId('mixing-equipment-add-save').click()

    const detail = page.getByTestId('mixing-equipment-detail')
    await expect(detail).toContainText(name)
    await expect(detail.getByTestId('mixing-equipment-no-curve')).toBeVisible()

    await detail.getByTestId('mixing-equipment-import-way-text').click()
    await detail.locator('#equipment-import-text').fill(UMIK_CAL)
    await detail.getByTestId('mixing-equipment-import-submit').click()
    await expect(detail.getByTestId('mixing-equipment-imported')).toBeVisible()
    const calibration = detail.getByTestId('mixing-equipment-calibration')
    await expect(calibration).toContainText('for this unit')
    await expect(calibration).toContainText('serial 7023456')

    await page.getByTestId('mixing-equipment-filter-mine').click()
    const row = page
      .getByTestId('mixing-equipment-list')
      .getByRole('button', { name: new RegExp(name) })
    await expect(row).toBeVisible()
    await detail.getByTestId('mixing-equipment-remove').click()
    const confirm = page.getByTestId('mixing-equipment-remove-confirm')
    await confirm.getByRole('button', { name: 'Remove' }).click()
    await expect(row).toHaveCount(0)
    await expect(detail).toHaveCount(0)
  })
  test("on a phone the open mic takes the list's place, with 44 px targets", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=settings&section=equipment')
    const header = page
      .getByTestId('mixing-setup-equipment')
      .getByTestId('page-header')
    const line = await header.locator('p').boundingBox()
    const add = await page.getByTestId('mixing-equipment-add').boundingBox()
    if (!line || !add) throw new Error('nothing drawn')
    expect(add.y).toBeGreaterThanOrEqual(line.y + line.height)
    expect(add.height).toBeGreaterThanOrEqual(44)

    await page.getByTestId('mixing-equipment-filter-stage').click()
    const list = page.getByTestId('mixing-equipment-list')
    const row = list.getByTestId('mixing-equipment-list-row-shure-sm58')
    expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await row.click()
    const detail = page.getByTestId('mixing-equipment-detail')
    await expect(detail.getByTestId('mixing-equipment-response')).toBeVisible()
    await expect(list).toBeHidden()
    const box = await detail.boundingBox()
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390)
    await page.getByRole('button', { name: 'Back to the list' }).click()
    await expect(list).toBeVisible()
  })

  test('in Romanian the equipment shows no English', async ({ page }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/mixing?view=settings&section=equipment')
    const section = page.getByTestId('mixing-setup-equipment')
    await expect(section).toContainText('Echipament')
    expect(await englishWordsIn(section)).toEqual([])
    await page.getByTestId('mixing-equipment-filter-stage').click()
    await page.getByTestId('mixing-equipment-list-row-shure-sm58').click()
    await expect(section.getByTestId('mixing-equipment-response')).toBeVisible()
    expect(await englishWordsIn(section)).toEqual([])
    await page.getByTestId('mixing-equipment-add').click()
    await expect(section.getByTestId('mixing-equipment-add-form')).toBeVisible()
    expect(await englishWordsIn(section)).toEqual([])
  })
})
