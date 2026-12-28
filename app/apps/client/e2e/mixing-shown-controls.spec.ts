import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { installFakeAgent, removeFakeAgents } from './helpers/fake-agents'
import { setMixingPane } from './helpers/mixing-panes'
import { openAgent } from './helpers/open-agent'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The mixer's own controls as pictures (CH-338): an agent shows a knob, a
 * compressor's or gate's curve, a strip, a graphic EQ, a ring-out or an EQ
 * read from the console (`of`), drawn by the same components as the mixer,
 * before → after; a row in Changes opens to its control the same way. They
 * are pictures: labelled so, nothing to drag, and nothing reaches the mixer.
 */

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

async function newestChangeId(request: APIRequestContext): Promise<number> {
  const res = await request.get('/api/mixing/changes?limit=1')
  expect(res.ok()).toBe(true)
  const [newest] = (await res.json()).data.changes as { id: number }[]
  return newest?.id ?? 0
}

/** Channel 13's EQ bands 2 and 3 and its fader, as one change set; each change's id by its param. */
async function applyChanges(request: APIRequestContext) {
  const changes = [
    { param: 'eq/2/g', value: -4 },
    { param: 'eq/3/g', value: 3 },
    { param: 'level', value: -8 },
  ].map((c) => ({ target: { kind: 'channel', number: 13 }, ...c }))
  const res = await request.post('/api/mixing/apply', { data: { changes } })
  expect(res.ok(), await res.text()).toBe(true)
  const logged = await request.get('/api/mixing/changes?limit=10')
  const list = (await logged.json()).data.changes as {
    id: number
    change: { param: string }
  }[]
  const idOf = (param: string) => {
    const found = list.find((c) => c.change.param === param)
    if (!found) throw new Error(`no change of ${param}`)
    return found.id
  }
  return { eq: idOf('eq/3/g'), fader: idOf('level') }
}

async function startClaude(page: Page) {
  await openAgent(page, 'claude-code')
  const conversation = page.getByTestId('mixing-conversation')
  await expect(conversation).toHaveAttribute('data-can-input', 'true')
  return conversation
}

async function show(page: Page, conversation: Locator, word: string) {
  await page.getByTestId('mixing-conversation-input').fill(word)
  await page.getByTestId('mixing-conversation-send').click()
  return conversation.getByTestId('mixing-conversation-ui').last()
}

/** A picture: labelled so for the eye and for screen readers, and nothing in it can be turned. */
async function expectPicture(picture: Locator) {
  await expect(picture).toBeVisible()
  await expect(picture).toHaveAttribute('data-shown-control', 'true')
  await expect(picture).toHaveAttribute(
    'aria-label',
    /a picture of these values, it changes nothing on the mixer/,
  )
  await expect(picture).toContainText('Picture only')
  await expect(picture.getByRole('slider')).toHaveCount(0)
}

test.describe('Mixing › the mixer controls as pictures', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    await closeAll(request)
    removeFakeAgents()
    installFakeAgent('claude')
  })

  test.afterAll(async ({ request }) => {
    await closeAll(request)
    await request.post('/api/mixing/disconnect')
    removeFakeAgents()
  })

  test.beforeEach(async ({ page, request }) => {
    await closeAll(request)
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    await setAppLanguage(page, 'en')
  })

  test('an agent shows knobs, dynamics, a strip, a graphic EQ, a ring-out and an EQ read from the console', async ({
    page,
    request,
  }) => {
    const before = await newestChangeId(request)
    const conversation = await startClaude(page)

    const knobs = (await show(page, conversation, 'knobui')).getByTestId(
      'question-ui-knob',
    )
    await expectPicture(knobs)
    await expect(knobs.getByTestId('shown-knob')).toHaveCount(2)
    // The threshold turned from -12 to -24: its lost arc drawn dashed.
    const threshold = knobs.getByTestId('shown-knob').first()
    await expect(threshold).toContainText('-12.0 dB → -24.0 dB')
    await expect(threshold.locator('[data-arc="down"]')).toHaveCount(1)

    const dyn = (await show(page, conversation, 'dynui')).getByTestId(
      'question-ui-dynamics',
    )
    await expectPicture(dyn)
    await expect(dyn.getByTestId('shown-dynamics-curve')).toBeVisible()
    await expect(dyn.getByTestId('mixing-transfer-before')).toHaveCount(1)
    await expect(dyn.getByTestId('shown-reduction')).toBeVisible()
    await expect(dyn).toContainText('2:1 → 4:1')

    const gate = (await show(page, conversation, 'gateui')).getByTestId(
      'question-ui-dynamics',
    )
    await expectPicture(gate)
    await expect(gate).toContainText('Gate')
    await expect(gate.getByTestId('shown-reduction')).toHaveCount(0)

    const strip = (await show(page, conversation, 'stripui')).getByTestId(
      'question-ui-strip',
    )
    await expectPicture(strip)
    await expect(strip.getByTestId('shown-fader-before')).toHaveCount(1)
    await expect(strip).toContainText('-10.0 dB → -4.0 dB')
    await expect(strip).toContainText('C → L20')
    await expect(strip.getByTestId('shown-mute')).toHaveAttribute(
      'data-muted',
      'false',
    )

    const geq = (await show(page, conversation, 'gequi')).getByTestId(
      'question-ui-geq',
    )
    await expectPicture(geq)
    await expect(geq.getByTestId('shown-geq-band')).toHaveCount(31)
    await expect(geq.locator('[data-changed="true"]')).toHaveCount(3)

    const ringout = (await show(page, conversation, 'ringui')).getByTestId(
      'question-ui-ringout',
    )
    await expectPicture(ringout)
    await expect(ringout.getByTestId('room-ringout-notch')).toHaveCount(2)
    await expect(ringout.getByTestId('room-ringout-mark')).toHaveCount(3)

    // Read from the console: channel 1's EQ now, dashed under the one proposed.
    const eq = (await show(page, conversation, 'eqofui')).getByTestId(
      'question-ui-eq-curve',
    )
    await expectPicture(eq)
    await expect(eq.getByTestId('mixing-eq-curve-before')).toHaveCount(1)
    await expect(eq).toContainText('Before')

    // A drag across a picture's handles moves nothing.
    const curve = eq.getByTestId('shown-eq-curve')
    const box = await curve.boundingBox()
    if (!box) throw new Error('no EQ curve')
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.7, box.y + 10, { steps: 5 })
    await page.mouse.up()

    expect(await newestChangeId(request)).toBe(before)
  })

  test('a Changes row opens to its control, before → after, and writes nothing', async ({
    page,
    request,
  }) => {
    const ids = await applyChanges(request)
    const before = await newestChangeId(request)

    await page.goto('/mixing')
    await setMixingPane(page, 'changes', true)
    const drawer = page.getByTestId('mixing-changes')
    // Made together: one line, opened to its changes.
    await drawer.getByTestId('mixing-change-group-toggle').first().click()
    const toggles = drawer.locator('[data-testid$="-picture"]')
    await expect(toggles.first()).toBeVisible()
    // Nothing is drawn until a row is opened.
    await expect(drawer.getByTestId('mixing-change-picture')).toHaveCount(0)

    // The fader, newest first: its old cap dashed.
    const fader = drawer.getByTestId(`mixing-change-${ids.fader}`)
    await fader.getByTestId(`mixing-change-${ids.fader}-picture`).click()
    const faderPicture = fader.getByTestId('mixing-change-picture')
    await expectPicture(faderPicture)
    await expect(faderPicture.getByTestId('shown-fader-before')).toHaveCount(1)
    await expect(faderPicture).toContainText('-8.0 dB')

    // The EQ: both bands' changes on one curve, the old curve dashed.
    const eqRow = drawer.getByTestId(`mixing-change-${ids.eq}`)
    await eqRow.getByTestId(`mixing-change-${ids.eq}-picture`).click()
    const eqPicture = eqRow.getByTestId('mixing-change-picture')
    await expectPicture(eqPicture)
    await expect(eqPicture.getByTestId('shown-eq-curve')).toBeVisible()
    await expect(eqPicture.getByTestId('mixing-eq-curve-before')).toHaveCount(1)
    await expect(
      eqRow.getByTestId(`mixing-change-${ids.eq}-picture`),
    ).toHaveAttribute('aria-expanded', 'true')

    await eqRow.getByTestId(`mixing-change-${ids.eq}-picture`).click()
    await expect(eqRow.getByTestId('mixing-change-picture')).toHaveCount(0)
    expect(await newestChangeId(request)).toBe(before)
  })
})
