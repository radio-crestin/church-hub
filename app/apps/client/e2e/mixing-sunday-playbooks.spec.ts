import { readFileSync } from 'node:fs'
import { join } from 'node:path'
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
 * The Sunday's playbooks as a setup guide with check marks (CH-312): the
 * agent pane lists the six in order with how far each is today; a step
 * ticks by itself from the app's real state (the console connecting), and
 * by hand (done, skipped, cleared); each step names its mixer. An agent in
 * Church Hub has every playbook as a skill, says each step it finished in
 * its chat, and asks the person with a card there, which the app also
 * shows as a notice on any page. The stand-in agent
 * (helpers/fake-claude-stream.mjs) speaks Claude Code's protocol.
 */

async function tool(
  request: APIRequestContext,
  name: string,
  input: object = {},
) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).data
}

async function closeAll(request: APIRequestContext) {
  const list = await request.get('/api/mixing/terminals')
  for (const terminal of (await list.json()).data.terminals) {
    await request.delete(`/api/mixing/terminals/${terminal.id}`)
  }
}

/** Today's marks of power-up cleared, nobody running it. */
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

/** The Mixing desk with the agent pane open, power-up's checklist shown. */
async function openPowerUp(page: Page) {
  await page.goto('/mixing?view=mixer')
  await openAgentSection(page, 'playbooks')
  const sunday = page.getByTestId('mixing-sunday')
  await expect(sunday).toBeVisible()
  await sunday.getByTestId('mixing-sunday-power-up').click()
  const open = page.getByTestId('mixing-sunday-open')
  await expect(open).toHaveAttribute('data-playbook', 'power-up')
  return { sunday, open }
}

test.describe('Mixing: the Sunday playbooks', () => {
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
    await freshPowerUp(request)
  })

  test('a step ticks when the console connects, and by hand', async ({
    page,
    request,
  }) => {
    await request.post('/api/mixing/disconnect')
    const { sunday, open } = await openPowerUp(page)
    const titles = sunday.locator(
      '[data-testid^="mixing-sunday-"][type="button"]',
    )
    await expect(titles).toHaveText([
      /Set up the room/,
      /Prepare Sunday/,
      /Power up and check lines/,
      /Soundcheck and mix/,
      /Run the service/,
      /Save and shut down/,
    ])
    const step = (n: number) => open.getByTestId(`mixing-playbook-step-${n}`)

    // Each step says the mixer it acts on: the console, or the virtual mixer.
    await expect(step(2).getByTestId('mixer-tag')).toHaveAttribute(
      'data-mixer',
      'console',
    )
    await expect(step(3).getByTestId('mixer-tag')).toHaveText('Virtual mixer')

    // Real state: no console yet, then the practice mixer connects.
    await expect(step(2)).toHaveAttribute('data-state', 'todo')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await expect(step(2)).toHaveAttribute('data-state', 'verified')
    await expect(
      step(2).getByTestId('mixing-playbook-step-subtitle'),
    ).toHaveText('Seen by Church Hub')
    // Church Hub's own tick can't be undone by hand.
    await expect(
      step(2).getByTestId('mixing-playbook-step-mark'),
    ).not.toHaveRole('button')

    // By hand: ticked, its count goes up; cleared, back to do.
    const count = sunday
      .getByTestId('mixing-sunday-power-up')
      .getByTestId('mixing-sunday-count')
    const before = await count.textContent()
    await step(1).getByRole('button', { name: 'Mark step 1 done' }).click()
    await expect(step(1)).toHaveAttribute('data-state', 'done')
    await expect(
      step(1).getByTestId('mixing-playbook-step-subtitle'),
    ).toContainText('You ·')
    await expect(count).not.toHaveText(before ?? '')
    await step(1)
      .getByRole('button', { name: 'Clear the mark of step 1' })
      .click()
    await expect(step(1)).toHaveAttribute('data-state', 'todo')
    await expect(count).toHaveText(before ?? '')

    // The step a run is on can be skipped; it opens where it is done.
    await tool(request, 'playbook_progress', {
      playbookId: 'power-up',
      step: 4,
      status: 'running',
    })
    await expect(step(4)).toHaveAttribute('data-state', 'current')
    await expect(step(4).getByTestId('mixing-playbook-step-open')).toHaveText(
      /Open Stage/,
    )
    await step(4).getByTestId('mixing-playbook-step-skip').click()
    await expect(step(4)).toHaveAttribute('data-state', 'skipped')
    await expect(
      step(4).getByTestId('mixing-playbook-step-subtitle'),
    ).toHaveText('Skipped')
  })

  for (const [language, opens] of [
    ['en', 'Open AI agents'],
    ['ro', 'Deschide Agenți AI'],
  ] as const) {
    test(`each step names where it is done in words, and Protect the preacher opens it (${language})`, async ({
      page,
    }) => {
      await setAppLanguage(page, language)
      await page.goto('/mixing?view=mixer')
      await openAgentSection(page, 'playbooks')
      await page.getByTestId('mixing-sunday-room-setup').click()
      const open = page.getByTestId('mixing-sunday-open')
      await expect(open).toHaveAttribute('data-playbook', 'room-setup')

      const protect = open
        .getByTestId('mixing-playbook-step-5')
        .getByTestId('mixing-playbook-step-open')
      await expect(protect).toHaveText(opens)
      // A text that is missing shows its key: "setup.sections.safety".
      for (const place of await open
        .getByTestId('mixing-playbook-step-open')
        .allTextContents()) {
        expect(place).not.toMatch(/\w[.:]\w/)
      }
      await protect.click()
      await expect(page).toHaveURL('/settings/mixing/agents')
      await expect(page.getByTestId('mixing-preacher-channel')).toBeVisible()
    })
  }

  test('an agent has the playbooks as skills, says each step in its chat and asks with a card and a notice', async ({
    page,
    request,
  }) => {
    await connectFreshPracticeMixer(request)
    const { open } = await openPowerUp(page)

    // Guide me starts Claude Code on the playbook, in its chat.
    await open.getByTestId('mixing-playbook-guide').click()
    await expect(page).toHaveURL(/view=agents/)
    const conversation = page.getByTestId('mixing-conversation')
    await expect(conversation).toHaveAttribute('data-connected', 'true')

    // The session's folder holds every playbook as a skill, the Sunday's too.
    const list = await request.get('/api/mixing/terminals')
    const [terminal] = (await list.json()).data.terminals
    for (const skill of ['sunday', 'power-up', 'line-check']) {
      const file = readFileSync(
        join(terminal.sessionDir, 'skills', skill, 'SKILL.md'),
        'utf8',
      )
      expect(file).toContain(`name: "${skill}"`)
      expect(file).toContain('playbook_status')
    }
    expect(
      readFileSync(
        join(terminal.sessionDir, '.codex', 'skills', 'power-up', 'SKILL.md'),
        'utf8',
      ),
    ).toContain('ask_user')

    // The step it finished, in its chat, with its note.
    const line = conversation.getByTestId('mixing-conversation-playbook')
    await expect(line).toContainText('Step 1 done · Power on, amps last')
    await expect(line).toContainText('Everything is on, the amps last.')

    // Its question: a card with the step and the mixer, and a box of my own.
    const card = conversation.getByTestId('mixing-conversation-question')
    await expect(card).toHaveAttribute('data-status', 'pending')
    await expect(
      card.getByTestId('mixing-conversation-question-context'),
    ).toContainText('Power up and check lines · step 2: Connect the console')
    await expect(card.getByTestId('mixer-tag')).toHaveText('Console')

    // Anywhere else in the app, a notice says it waits; Answer opens its chat.
    await page.goto('/songs')
    const notice = page.getByTestId('mixing-agent-waiting')
    await expect(notice).toContainText(/Claude( \d+)? is asking you/)
    await expect(notice).toContainText('Is the console on and on the network?')
    await notice.getByTestId('mixing-agent-waiting-answer').click()
    await expect(page).toHaveURL(/view=agents/)
    await expect(notice).toHaveCount(0)

    // So does Answer over another terminal, on the same page.
    await page.getByTestId('mixing-terminal-new').click()
    await page.getByTestId('mixing-terminal-new-shell').click()
    await expect(page.getByTestId('mixing-terminal')).toBeVisible()
    await expect(conversation).toHaveCount(0)
    await notice.getByTestId('mixing-agent-waiting-answer').click()
    await expect(notice).toHaveCount(0)

    // My own words answer it; they go to the agent as my next message.
    await card
      .getByTestId('mixing-conversation-own-answer')
      .fill('It is on, go ahead')
    await card.getByTestId('mixing-conversation-answer').click()
    await expect(card).toHaveAttribute('data-status', 'answered')
    await expect(conversation).toContainText(
      'Answer to "Is the console on and on the network?": It is on, go ahead',
    )

    // The pane follows the run: step 1 done by the agent.
    const desk = await page.context().newPage()
    await setAppLanguage(desk, 'en')
    const { open: deskOpen } = await openPowerUp(desk)
    await expect(
      deskOpen.getByTestId('mixing-playbook-step-1'),
    ).toHaveAttribute('data-state', 'done')
    await expect(
      deskOpen
        .getByTestId('mixing-playbook-step-1')
        .getByTestId('mixing-playbook-step-subtitle'),
    ).toContainText('Claude Code ·')
    await expect(
      deskOpen.getByTestId('mixing-playbook-open-chat'),
    ).toBeVisible()
    await desk.close()
  })
})
