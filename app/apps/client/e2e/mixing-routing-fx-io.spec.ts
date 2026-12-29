import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { changeRowsSince, lastChangeId } from './helpers/change-rows'
import { setMixingPane } from './helpers/mixing-panes'
import { openMixerSettings } from './helpers/open-mixer-settings'

/**
 * The mixer's own page in Settings › Mixing › Devices on an XR18 (the UDP emulator), In/Out and Preferences: the
 * outs it has, a USB send's source and tap and the phones' source changed
 * from their lists and landed on the console, an out a room's speaker uses
 * marked as used, and a link and a solo preference switched and read back.
 * On a phone the rows stack and stay 44px targets.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator

async function tool(
  request: APIRequestContext,
  name: string,
  input: object,
): Promise<unknown> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data
}

/** What the console holds at an address now (its wire value). */
async function onConsole(address: string) {
  return (await emulator.mixer.request(address)).args[0]
}

async function consoleParam(request: APIRequestContext, address: string) {
  const section = address.slice(1, address.lastIndexOf('/'))
  const res = await request.get(
    `/api/mixing/params?target=console&section=${encodeURIComponent(section)}`,
  )
  expect(res.status()).toBe(200)
  const params = (await res.json()).data as {
    address: string
    value: unknown
  }[]
  return params.find((p) => p.address === address)?.value
}

test.describe('Mixing: a mixer’s In/Out and Preferences', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/03/config/name', 'Piano')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
    // A retry finds the room the last attempt made.
    await request.post('/api/mixing/tools/room_delete', {
      data: { roomId: 'io-hall', confirm: true },
    })
    await tool(request, 'room_create', {
      name: 'IO hall',
      dimensions: { length: 10, width: 8, height: 4 },
    })
    await tool(request, 'room_set_speaker', {
      roomId: 'io-hall',
      name: 'Stage wedge',
      position: { x: 4, y: 1, z: 0.3 },
      output: { kind: 'bus', number: 2, physical: { port: 'aux', number: 2 } },
    })
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'room_delete', { roomId: 'io-hall', confirm: true })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test("In/Out lists the XR18's outs, edits them on the console and marks what a room uses", async ({
    page,
    request,
  }) => {
    const before = await lastChangeId(request)
    await setAppLanguage(page, 'en')
    await openMixerSettings(page)
    await expect(page.getByTestId('mixing-routing-main')).toContainText(
      'Phones',
    )
    await expect(
      page.getByTestId('mixing-routing-aux').getByRole('listitem'),
    ).toHaveCount(6)
    await expect(
      page.getByTestId('mixing-routing-ultranet').getByRole('listitem'),
    ).toHaveCount(16)
    await expect(
      page.getByTestId('mixing-routing-usb').getByRole('listitem'),
    ).toHaveCount(18)

    // The aux out the room's wedge is plugged into says so.
    const aux2 = page
      .getByTestId('mixing-routing-aux')
      .getByRole('listitem')
      .nth(1)
    await expect(aux2.getByTestId('mixing-routing-used-by')).toHaveText(
      'Used by speaker “Stage wedge” in IO hall. Changing it breaks that.',
    )

    // A fresh XR18's USB 3 takes socket In 1; tapped before its EQ, 0-15 are the channels, by name.
    const usb3 = page.getByTestId('mixing-console-routing-usb-03-src')
    const tap = page.getByTestId('mixing-console-routing-usb-03-pos')
    await expect(usb3.locator('option[value="2"]')).toHaveText('In 3')
    await tap.selectOption('PREEQ')
    await expect
      .poll(() => onConsole('/routing/usb/03/pos'))
      .toBe(4 /* PREEQ */)
    await expect(tap.locator('option:checked')).toHaveText('Before EQ')
    await expect(usb3.locator('option[value="2"]')).toHaveText('Ch 3 · Piano')

    // Then it carries Bus 1.
    await usb3.selectOption('26')
    await expect.poll(() => onConsole('/routing/usb/03/src')).toBe(26)
    await expect(usb3.locator('option:checked')).toHaveText('Bus 1')

    // The phones play the solo bus.
    const phones = page.getByTestId('mixing-console-routing-main-02')
    await phones.selectOption('1')
    await expect.poll(() => onConsole('/routing/main/02')).toBe(1)
    await expect(phones.locator('option:checked')).toHaveText(
      'Solo (the phones’ mix)',
    )

    // Changes names each out as In/Out does, never by its address.
    await page.goto('/mixing')
    await setMixingPane(page, 'changes', true)
    const changes = page.getByTestId('mixing-pane-changes')
    await expect(changes).toContainText('USB 3 tap point')
    await expect(changes).toContainText('USB 3 source')
    await expect(changes).toContainText('Phones source')
    const own = await changeRowsSince(changes, before)
    expect(own.length).toBeGreaterThanOrEqual(3)
    expect(own.filter((row) => row.includes('/routing/'))).toEqual([])
    // Its values too: the tap and the source in words.
    await expect(changes).toContainText('→ Before EQ')
    await expect(changes).toContainText('→ Bus 1')
  })

  test("Preferences switch a link and a solo setting and read them back; the network's addresses are only shown", async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    // The first read asks the console for each of its mixer-wide preferences;
    // held here, the page says it is reading rather than showing empty groups.
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(
      '**/api/mixing/params?target=console&**',
      async (route) => {
        await held
        await route.continue()
      },
    )
    await openMixerSettings(page)
    await expect(page.getByTestId('mixing-preferences-reading')).toHaveText(
      'Reading the mixer…',
    )
    await expect(page.getByTestId('mixing-preferences-link')).toHaveCount(0)
    release()
    const linkEq = page.getByTestId('mixing-detail-console--config-linkcfg-eq')
    await expect(linkEq).toHaveAttribute('aria-pressed', 'false', {
      timeout: 15_000,
    })
    await linkEq.click()
    await expect.poll(() => onConsole('/config/linkcfg/eq')).toBe(1)
    await expect(linkEq).toHaveAttribute('aria-pressed', 'true')

    const mono = page.getByTestId('mixing-detail-console--config-solo-mono')
    await mono.click()
    await expect.poll(() => onConsole('/config/solo/mono')).toBe(1)

    const powerOn = page.getByTestId('mixing-detail-console---prefs-ponmute')
    await powerOn.click()
    await expect.poll(() => consoleParam(request, '/-prefs/ponmute')).toBe(true)
    await expect(powerOn).toHaveAttribute('aria-pressed', 'true')

    const source = page.getByTestId('mixing-console-config-solo-source')
    await source.selectOption('LRPFL')
    await expect.poll(() => onConsole('/config/solo/source')).toBe(2)
    await expect(page.getByTestId('mixing-preferences-address')).toHaveText(
      '127.0.0.1',
    )
    await expect(
      page.getByTestId('mixing-preferences-network').locator('select, button'),
    ).toHaveCount(0)
    // The sample rate is a list now (CH-336), changed only once confirmed.
    await expect(
      page.getByTestId('mixing-console--prefs-clockrate'),
    ).toHaveValue('48K')

    // Logged as the list says it, not as the console's codes (OFF → LRPFL).
    await page.goto('/mixing')
    await setMixingPane(page, 'changes', true)
    const changes = page.getByTestId('mixing-pane-changes')
    await expect(changes).toContainText('Linked channels: EQ')
    await expect(changes).toContainText('Nothing → Main LR, solo before fader')
  })

  test("every preference's name shows whole, in English and Romanian", async ({
    page,
  }) => {
    for (const language of ['en', 'ro'] as const) {
      await setAppLanguage(page, language)
      await openMixerSettings(page)
      await expect(
        page.getByTestId('mixing-detail-console--config-solo-level'),
      ).toBeVisible({ timeout: 15_000 })
      const cut = await page
        .getByTestId('mixing-preferences')
        .locator('span')
        .evaluateAll((labels) =>
          labels
            .filter(
              (label) =>
                label.scrollWidth > label.clientWidth + 1 ||
                label.scrollHeight > label.clientHeight + 1,
            )
            .map((label) => label.textContent),
        )
      expect(cut, language).toEqual([])
    }
  })

  test('on a phone the rows stack and every list is a 44px target', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setAppLanguage(page, 'en')
    await openMixerSettings(page)
    const source = page.getByTestId('mixing-console-routing-aux-01-src')
    await expect(source).toBeVisible()
    const box = await source.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeLessThanOrEqual(390)
  })
})
