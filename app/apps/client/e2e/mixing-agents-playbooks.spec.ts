import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Settings › Playbooks (CH-281): the built-in playbooks, one open with its
 * steps following an agent's progress live (the run reported here through
 * playbook_progress's REST twin), the prompt that starts it, the editor
 * (a built-in edited becomes customized, Reset brings it back), and a new
 * playbook from the template, duplicated and deleted.
 */

const BUILTINS = [
  'room-setup',
  'prepare-sunday',
  'power-up',
  'soundcheck',
  'run-service',
  'shut-down',
  'console-setup',
  'line-check',
  'phone-line-check',
  'ring-out',
  'room-measurement',
  'stage-inputs',
  'vocal-blend',
]

async function tool(
  request: APIRequestContext,
  name: string,
  input: object = {},
) {
  return request.post(`/api/mixing/tools/${name}`, { data: input })
}

async function progress(
  request: APIRequestContext,
  step: number,
  status: 'running' | 'waiting-for-user',
  note?: string,
) {
  const res = await tool(request, 'playbook_progress', {
    playbookId: 'line-check',
    step,
    status,
    ...(note && { note }),
  })
  expect(res.ok()).toBe(true)
}

/** Back to the shipped playbooks: line-check not customized, the test's own gone. */
async function cleanUp(request: APIRequestContext) {
  await tool(request, 'app_reset_playbook', { id: 'line-check' })
  for (const id of ['my-playbook', 'my-playbook-copy']) {
    await tool(request, 'app_delete_playbook', { id })
  }
}

test.describe('Mixing: playbooks', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await cleanUp(request)
  })

  test.afterAll(async ({ request }) => {
    await cleanUp(request)
    await request.post('/api/mixing/disconnect')
  })

  test('a playbook runs its steps with progress', async ({ page, request }) => {
    await page.goto('/mixing?view=settings&section=playbooks')
    for (const id of BUILTINS) {
      const row = page.getByTestId(`mixing-playbook-row-${id}`)
      await expect(row).toBeVisible()
      await expect(row.getByTestId('mixing-playbook-source')).toHaveText(
        'Built-in',
      )
    }

    // Open: what it needs, the prompt that starts it, and its seven steps.
    await page.getByTestId('mixing-playbook-row-line-check').click()
    const open = page.getByTestId('mixing-playbook-open')
    await expect(
      open.getByRole('heading', { name: 'Line check', exact: true }),
    ).toBeVisible()
    await expect(page.getByTestId('mixing-playbook-prompt')).toContainText(
      'Run the Church Hub playbook line-check',
    )
    await expect(page.getByTestId('mixing-playbook-copy-prompt')).toBeVisible()
    const step = (n: number) => page.getByTestId(`mixing-playbook-step-${n}`)
    await expect(step(7)).toBeVisible()

    // The run follows each report live: the current step marked, the done ones checked.
    await progress(request, 1, 'running')
    await expect(step(1)).toHaveAttribute('aria-current', 'step')
    await expect(step(1)).toHaveAttribute('data-state', 'current')
    await expect(page.getByTestId('mixing-playbook-run')).toContainText(
      'step 1 of 7 · Running',
    )
    await progress(request, 2, 'running')
    await expect(step(2)).toHaveAttribute('data-state', 'current')
    await expect(step(1)).toHaveAttribute('data-state', 'done')
    await expect(step(3)).toHaveAttribute('data-state', 'todo')
    await progress(request, 2, 'waiting-for-user', 'Asked about a scene')
    await expect(
      step(2).getByTestId('mixing-playbook-step-subtitle'),
    ).toHaveText('Waiting for you')
    await expect(step(2).getByTestId('mixing-playbook-waiting')).toContainText(
      'Store a scene on the console',
    )
    await expect(step(2).getByTestId('mixing-playbook-step-note')).toHaveText(
      'Asked about a scene',
    )

    // Beside the desk, the agent pane shows the playbook running now, after the Sunday's.
    const desk = await page.context().newPage()
    await setAppLanguage(desk, 'en')
    await desk.goto('/mixing?view=mixer')
    const toggle = desk.getByTestId('mixing-pane-toggle-agent')
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click()
    }
    const running = desk.getByTestId('mixing-sunday-open')
    await expect(running).toHaveAttribute('data-playbook', 'line-check')
    await expect(running).toContainText('Line check')
    await expect(running.getByTestId('mixing-playbook-run')).toContainText(
      'step 2 of 7 · Waiting for you',
    )
    await expect(running.getByTestId('mixing-playbook-step-2')).toHaveAttribute(
      'data-state',
      'current',
    )
    await expect(running.getByTestId('mixing-playbook-waiting')).toContainText(
      'Store a scene on the console',
    )
    await desk.close()

    // Edited, the built-in becomes customized; Reset brings the shipped one back.
    await page.getByTestId('mixing-playbook-edit').click()
    const markdown = page.getByTestId('mixing-playbook-markdown')
    await expect(markdown).toHaveValue(/title: Line check\n/)
    const shipped = await markdown.inputValue()
    await markdown.fill(
      shipped.replace('title: Line check\n', 'title: Our line check\n'),
    )
    await page.getByTestId('mixing-playbook-save').click()
    await expect(
      open.getByRole('heading', { name: 'Our line check', exact: true }),
    ).toBeVisible()
    const source = open
      .getByTestId('mixing-playbook-about')
      .getByTestId('mixing-playbook-source')
    await expect(source).toHaveText('Customized')
    await page.getByTestId('mixing-playbook-reset').click()
    await page
      .getByTestId('mixing-playbook-confirm-reset')
      .getByRole('button', { name: 'Reset to built-in' })
      .click()
    await expect(source).toHaveText('Built-in')
    await expect(
      open.getByRole('heading', { name: 'Line check', exact: true }),
    ).toBeVisible()
    await expect(page.getByTestId('mixing-playbook-reset')).toHaveCount(0)

    // A new playbook starts from the template; a broken one is refused, saying why.
    await page.getByTestId('mixing-playbook-back').click()
    await page.getByTestId('mixing-playbook-new').click()
    await expect(markdown).toHaveValue(/name: my-playbook\n/)
    const template = await markdown.inputValue()
    await markdown.fill('Not a playbook')
    await page.getByTestId('mixing-playbook-save').click()
    await expect(page.getByTestId('mixing-playbook-save-error')).toBeVisible()
    await markdown.fill(template)
    await page.getByTestId('mixing-playbook-save').click()
    await expect(
      open.getByRole('heading', { name: 'My playbook', exact: true }),
    ).toBeVisible()
    await expect(source).toHaveText('Yours')

    // Duplicated, the copy opens; deleted, it leaves the list.
    await page.getByTestId('mixing-playbook-duplicate').click()
    await expect(
      open.getByRole('heading', { name: 'My playbook (copy)', exact: true }),
    ).toBeVisible()
    await page.getByTestId('mixing-playbook-delete').click()
    await page
      .getByTestId('mixing-playbook-confirm-delete')
      .getByRole('button', { name: 'Delete' })
      .click()
    await expect(page.getByTestId('mixing-playbooks')).toBeVisible()
    await expect(
      page.getByTestId('mixing-playbook-row-my-playbook-copy'),
    ).toHaveCount(0)
    await expect(
      page.getByTestId('mixing-playbook-row-my-playbook'),
    ).toBeVisible()
  })
})
