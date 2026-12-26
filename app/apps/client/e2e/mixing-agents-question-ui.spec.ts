import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { openAgentSection } from './helpers/agent-pane'
import { setAppLanguage } from './helpers/app-language'
import { installFakeAgent, removeFakeAgents } from './helpers/fake-agents'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Questions with their own UI (CH-337): an agent asks with a component
 * (ask_user's `ui`) or explains with one (show_ui). Predefined ones (a mic
 * placement drawn from the top and the side, a checklist…) are the app's
 * own; an agent-made one (TSX + Tailwind) is compiled by the server and
 * runs in a sandboxed frame with no network and no way into the app, and
 * answers by postMessage. The stand-in agent (helpers/fake-claude-stream.mjs
 * with helpers/fake-question-ui.mjs) speaks Claude Code's protocol.
 */

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

async function tool(
  request: APIRequestContext,
  name: string,
  input: object = {},
) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).data
}

/** Today's marks of power-up cleared, nobody running it (the Sunday playbooks spec shares it). */
async function freshPowerUp(request: APIRequestContext) {
  const status = await tool(request, 'playbook_status', {
    playbookId: 'power-up',
  })
  for (const step of status.steps) {
    if (step.mark) {
      await tool(request, 'app_mark_playbook_step', {
        playbookId: 'power-up',
        step: step.number,
        state: 'clear',
      })
    }
  }
  await tool(request, 'playbook_progress', {
    playbookId: 'power-up',
    step: 1,
    status: 'stopped',
  })
}

async function startClaude(page: Page) {
  await page.goto('/mixing?view=agents')
  await expect(page.getByTestId('mixing-terminal-new-card')).toBeVisible()
  await page.getByTestId('mixing-terminal-agent-claude-code').click()
  await page.getByTestId('mixing-terminal-start').click()
  const conversation = page.getByTestId('mixing-conversation')
  await expect(conversation).toHaveAttribute('data-connected', 'true')
  await expect(conversation).toHaveAttribute('data-can-input', 'true')
  return conversation
}

async function write(page: Page, text: string) {
  await page.getByTestId('mixing-conversation-input').fill(text)
  await page.getByTestId('mixing-conversation-send').click()
}

test.describe('Mixing › Agents: questions with their own UI', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    await closeAll(request)
    removeFakeAgents()
    installFakeAgent('claude')
  })

  test.afterAll(async ({ request }) => {
    await closeAll(request)
    await freshPowerUp(request)
    await request.post('/api/mixing/disconnect')
    removeFakeAgents()
  })

  test.beforeEach(async ({ page, request }) => {
    await closeAll(request)
    await setAppLanguage(page, 'en')
  })

  test('a mic placement question is drawn and answered, and show_ui explains with one', async ({
    page,
  }) => {
    const conversation = await startClaude(page)
    // The page stays on screen while the first question's texts load: it
    // never blinks out, taking the operator's focus (a fader's keys) with it.
    await page.evaluate(() => {
      const shown = document.querySelector<HTMLElement>(
        '[data-testid="mixing-page"]',
      )
      if (!shown) throw new Error('no Mixing page')
      new MutationObserver(() => {
        if (shown.style.display === 'none') shown.dataset.blinked = 'true'
      }).observe(shown, { attributes: true, attributeFilter: ['style'] })
    })

    await write(page, 'micui')
    const card = conversation.getByTestId('mixing-conversation-question')
    await expect(card).toHaveAttribute('data-status', 'pending')
    const ui = card.getByTestId('question-ui')
    await expect(ui).toHaveAttribute('data-ui-type', 'mic-placement')
    await expect(page.getByTestId('mixing-page')).not.toHaveAttribute(
      'data-blinked',
      'true',
    )
    // Drawn from the top and the side, with what to do in words.
    await expect(ui.getByRole('img')).toHaveCount(2)
    await expect(ui).toContainText('Beta 52A')
    await expect(ui).toContainText('5 cm')
    await expect(ui).toContainText('20°')
    await expect(ui).toContainText('Halfway between the beater and the shell')

    await card.getByRole('button', { name: /Yes, it is/ }).click()
    await card.getByTestId('mixing-conversation-answer').click()
    await expect(card).toHaveAttribute('data-status', 'answered')
    await expect(conversation).toContainText(
      'Answer to "Is the kick mic placed like this?": Yes, it is (Recommended)',
    )

    // An explanation asks nothing: the same drawing, under the agent's words.
    await write(page, 'showui')
    const shown = conversation.getByTestId('mixing-conversation-ui')
    await expect(shown).toContainText('Place the kick mic like this.')
    await expect(shown.getByRole('img')).toHaveCount(2)
    await expect(conversation).toContainText('show_ui: {"data":{"shown":true}}')
  })

  test('the stage pick, choice cards and number answer; the EQ curve, level and before/after explain', async ({
    page,
  }) => {
    const conversation = await startClaude(page)
    const lastCard = () =>
      conversation.getByTestId('mixing-conversation-question').last()

    // The stage: Enter picks its centre, the arrows move it.
    await write(page, 'stageui')
    await lastCard().getByTestId('question-ui-stage-area').focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowRight')
    await expect(
      lastCard().getByTestId('question-ui-stage-pick'),
    ).toBeAttached()
    await lastCard().getByTestId('mixing-conversation-answer').click()
    await expect(conversation).toContainText(
      'Answer to "Where does the choir stand?": 4.3 m from the left, 2.5 m from the front edge',
    )

    await write(page, 'cardsui')
    await expect(lastCard()).toContainText('Recommended')
    await lastCard()
      .getByRole('button', { name: /Notch 2.5 kHz/ })
      .click()
    await lastCard().getByTestId('mixing-conversation-answer').click()
    await expect(conversation).toContainText(
      'Answer to "How do we stop the feedback?": Notch 2.5 kHz',
    )

    await write(page, 'numberui')
    await lastCard().getByTestId('question-ui-number-box').fill('95')
    await lastCard().getByTestId('mixing-conversation-answer').click()
    await expect(conversation).toContainText(
      'Answer to "How loud should the band be?": 95 dB SPL',
    )

    // Explanations: each drawn in the chat, nothing to answer.
    for (const [word, testId, text] of [
      ['equi', 'question-ui-eq-curve', 'Lead vocal'],
      ['levelui', 'question-ui-level-target', 'Main peaks'],
      ['beforeafterui', 'question-ui-before-after', '+36 dB'],
    ]) {
      await write(page, word)
      const shown = conversation
        .getByTestId('mixing-conversation-ui')
        .last()
        .getByTestId(testId)
      await expect(shown).toBeVisible()
      await expect(shown).toContainText(text)
    }
    await expect(
      conversation.getByTestId('mixing-conversation-question'),
    ).toHaveCount(3)
  })

  test("an agent-made component is drawn with the design's tokens and answers the question", async ({
    page,
  }) => {
    const conversation = await startClaude(page)

    await write(page, 'customui')
    // A palette class makes no style, and the agent is told so.
    await expect(conversation).toContainText('These classes make no style')
    await expect(conversation).toContainText('bg-gray-800')

    const card = conversation.getByTestId('mixing-conversation-question')
    const custom = card.getByTestId('question-ui-custom')
    await expect(custom).toHaveAttribute('data-state', 'ready')
    const frame = card.getByTestId('question-ui-custom-frame')
    await expect(frame).toHaveAttribute('sandbox', 'allow-scripts')

    // Its own buttons, styled by the tokens (blue for the action).
    const inside = frame.contentFrame()
    await inside.getByRole('button', { name: '1.5 m', exact: true }).click()
    const use = inside.getByRole('button', { name: 'Use 1.5 m' })
    await expect(use).toHaveCSS('background-color', 'rgb(0, 112, 221)')
    await use.click()
    await card.getByTestId('mixing-conversation-answer').click()
    await expect(card).toHaveAttribute('data-status', 'answered')
    await expect(conversation).toContainText(
      'Answer to "How far apart are the choir mics?": 1.5 m apart',
    )

    // Had it frozen the app (it never finished loading), it waits for a tap
    // next time, after a restart too (nothing of it cached); nothing of it
    // runs before the tap, so no render deadline passes behind the card.
    // Once drawn, it is no longer held.
    const hash = await custom.getAttribute('data-hash')
    await page.evaluate(
      (left) =>
        localStorage.setItem('church-hub-ui-loading', JSON.stringify([left])),
      hash,
    )
    await page.reload()
    await expect(conversation).toHaveAttribute('data-can-input', 'true')
    await write(page, 'customui')
    const again = conversation
      .getByTestId('mixing-conversation-question')
      .last()
    await expect(again.getByTestId('question-ui-custom-held')).toContainText(
      'Last time this froze the app.',
    )
    await expect(again.getByTestId('question-ui-custom-frame')).toHaveCount(0)
    // Past the render deadline (3 s), which must not run behind the card.
    await page.waitForTimeout(3500)
    await again.getByTestId('question-ui-custom-load').click()
    await expect(again.getByTestId('question-ui-custom')).toHaveAttribute(
      'data-state',
      'ready',
    )
    expect(
      await page.evaluate(() => localStorage.getItem('church-hub-ui-loading')),
    ).toBe('[]')
  })

  test('an agent-made component that loops forever or leaves for a web page is closed, and the app keeps working', async ({
    page,
  }) => {
    const conversation = await startClaude(page)

    // A loop that never ends is stopped by its guard: the fallback shows,
    // and the app still answers.
    await write(page, 'loopui')
    const looping = conversation
      .getByTestId('mixing-conversation-question')
      .last()
    await expect(
      looping.getByTestId('question-ui-custom-fallback'),
    ).toContainText('This took too long to show.')
    await looping
      .getByTestId('mixing-conversation-own-answer')
      .fill('It stopped')
    await looping.getByTestId('mixing-conversation-answer').click()
    await expect(conversation).toContainText(
      'Answer to "Does the looping one stop?": It stopped',
    )
    // It finished loading (it failed), so it won't wait for a tap next time.
    expect(
      await page.evaluate(() => localStorage.getItem('church-hub-ui-loading')),
    ).toBe('[]')

    // One that leaves for a web page is closed as soon as the page loads.
    await write(page, 'navui')
    const leaving = conversation
      .getByTestId('mixing-conversation-question')
      .last()
    await expect(
      leaving.getByTestId('question-ui-custom-fallback'),
    ).toContainText('This tried to open a web page, so it was closed.')
    await expect(leaving.getByTestId('question-ui-custom-frame')).toHaveCount(0)
    await expect(leaving).toHaveAttribute('data-status', 'pending')
    await expect(page).toHaveURL(/view=agents/)
  })

  test('an agent-made component reaches neither the network nor the app, and a broken one falls back', async ({
    page,
  }) => {
    // Chromium reports a request the CSP blocks (as blocked:csp), but none
    // gets an answer: nothing reached the server.
    const answered: string[] = []
    page.on('response', (response) => {
      if (response.url().includes('/api/escape-probe'))
        answered.push(response.url())
    })
    const conversation = await startClaude(page)

    await write(page, 'escapeui')
    const card = conversation.getByTestId('mixing-conversation-question')
    const inside = card.getByTestId('question-ui-custom-frame').contentFrame()
    await expect(inside.getByText(/fetch (blocked|open)/)).toBeVisible()
    await expect(inside.getByText(/fetch/)).toHaveText(
      'parent blocked, storage blocked, cookie blocked, fetch blocked',
    )
    await card.getByTestId('mixing-conversation-answer').click()
    await expect(conversation).toContainText(
      'Answer to "What could the component reach?": parent blocked, storage blocked, cookie blocked, fetch blocked',
    )
    // Not even its image went out: the CSP stops it before the network.
    expect(answered).toEqual([])
    await expect(page).toHaveURL(/view=agents/)

    // One that throws: its title and why, and my own words still answer.
    await write(page, 'brokenui')
    const broken = conversation
      .getByTestId('mixing-conversation-question')
      .last()
    const fallback = broken.getByTestId('question-ui-custom-fallback')
    await expect(fallback).toContainText('Broken component')
    await expect(fallback).toContainText('the component broke on purpose')
    await broken
      .getByTestId('mixing-conversation-own-answer')
      .fill('I see the fallback')
    await broken.getByTestId('mixing-conversation-answer').click()
    await expect(conversation).toContainText(
      'Answer to "Does the broken one show its fallback?": I see the fallback',
    )
  })

  test('the Guide me panel shows the question with its checklist and answers it there', async ({
    page,
    request,
  }) => {
    await freshPowerUp(request)
    await connectFreshPracticeMixer(request)
    await page.goto('/mixing?view=mixer')
    await openAgentSection(page, 'playbooks')
    await page
      .getByTestId('mixing-sunday')
      .getByTestId('mixing-sunday-power-up')
      .click()
    await page
      .getByTestId('mixing-sunday-open')
      .getByTestId('mixing-playbook-guide')
      .click()
    const conversation = page.getByTestId('mixing-conversation')
    await expect(
      conversation.getByTestId('mixing-conversation-question'),
    ).toHaveAttribute('data-status', 'pending')

    // On the desk, the guide holds the agent's question above its steps, though
    // Church Hub already sees step 2 (the console) done.
    const desk = await page.context().newPage()
    await setAppLanguage(desk, 'en')
    await desk.goto('/mixing?view=mixer')
    await openAgentSection(desk, 'playbooks')
    await desk
      .getByTestId('mixing-sunday')
      .getByTestId('mixing-sunday-power-up')
      .click()
    const guide = desk.getByTestId('mixing-sunday-open')
    await expect(guide.getByTestId('mixing-playbook-step-2')).toHaveAttribute(
      'data-state',
      'verified',
    )
    await expect(guide.getByTestId('mixing-playbook-waiting')).toHaveCount(0)
    const asked = guide.getByTestId('mixing-waiting-question')
    await expect(asked).toContainText('Is the console on and on the network?')
    await asked.getByText('Console on', { exact: true }).click()
    await asked.getByText('Network cable in', { exact: true }).click()
    await asked.getByTestId('mixing-conversation-answer').click()
    await expect(asked).toHaveCount(0)
    await desk.close()

    // The agent heard it, and its chat shows the card answered.
    await expect(conversation).toContainText(
      'Answer to "Is the console on and on the network?": All done: Console on, Network cable in',
    )
    await expect(
      conversation.getByTestId('mixing-conversation-question'),
    ).toHaveAttribute('data-status', 'answered')
  })
})
