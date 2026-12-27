import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * What agents remember and the sound notes (CH-281), as people see them:
 * Settings › Memory lists the console's rows an agent wrote, and a person edits,
 * pins, moves to History, restores and deletes them; a sound note written in
 * the Detail pane marks its strip and shows among the changes.
 */

interface MemoryRow {
  id: number
  section: 'pinned' | 'observations' | 'history'
  text: string
}

interface SoundNote {
  id: string
  text: string
  strip: string | null
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as T
}

/** An MCP client signed in with the agent token, as Claude Code connects. */
async function agentClient(request: APIRequestContext): Promise<Client> {
  const res = await request.get('/api/mixing/agents/connection')
  const { url, token } = (await res.json()).data as {
    url: string
    token: string
  }
  const client = new Client({ name: 'e2e-agent', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Church-Hub-Agent': 'claude-code',
        },
      },
    }),
  )
  return client
}

/** Lead Vox's note with this text, once it is saved. */
async function leadVoxNote(
  request: APIRequestContext,
  text: string,
): Promise<SoundNote | undefined> {
  const notes = await tool<SoundNote[]>(request, 'sound_notes_get', {
    strip: 'channel:13',
  })
  return notes.find((note) => note.text === text)
}

async function consoleRows(request: APIRequestContext): Promise<MemoryRow[]> {
  return (await tool<{ rows: MemoryRow[] }>(request, 'device_memory_get')).rows
}

test.describe('Mixing: memory and sound notes', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('memory rows are edited, pinned and restored', async ({
    page,
    request,
  }) => {
    const stamp = Date.now()
    const text = `Lead Vox hums below 100 Hz (${stamp})`
    const client = await agentClient(request)
    try {
      const added = await client.callTool({
        name: 'device_memory_add_observation',
        arguments: { text, topic: 'quirk' },
      })
      expect(added.isError ?? false).toBe(false)
    } finally {
      await client.close()
    }
    const row = (await consoleRows(request)).find((r) => r.text === text)
    if (!row) throw new Error('the agent’s row is not in the memory')
    const rowId = `mixing-memory-row-${row.id}`

    await page.goto('/settings/mixing/memory')
    const panel = page.getByTestId('mixing-memory-device')
    const observations = panel.getByTestId('mixing-memory-section-observations')
    const shown = observations.getByTestId(rowId)
    await expect(shown).toContainText(text)
    await expect(shown.getByTestId(`${rowId}-meta`)).toContainText(
      'Claude Code',
    )

    // Edit: the row keeps its agent and says a person rewrote it.
    await shown.getByTestId(`${rowId}-edit`).click()
    const editor = panel.getByTestId(`${rowId}-editor-text`)
    await editor.fill(`${text}, cut at 80 Hz`)
    await editor.press('Enter')
    await expect(panel.getByTestId(rowId)).toContainText('cut at 80 Hz')
    await expect(panel.getByTestId(`${rowId}-meta`)).toContainText(
      'Claude Code, edited by you',
    )

    // Pin: it moves to Pinned, above every other row.
    await panel.getByTestId(`${rowId}-pin`).click()
    const pinned = panel.getByTestId('mixing-memory-section-pinned')
    await expect(pinned.getByTestId(rowId)).toBeVisible()
    // Other pinned rows may be there too: this one comes before every unpinned one.
    const order = () =>
      panel
        .locator('[data-testid^="mixing-memory-row-"][data-section]')
        .evaluateAll((rows, id) => {
          const sections = rows.map((r) => r.getAttribute('data-section'))
          const at = rows.findIndex((r) => r.getAttribute('data-testid') === id)
          const firstUnpinned = sections.findIndex((s) => s !== 'pinned')
          return at >= 0 && (firstUnpinned < 0 || at < firstUnpinned)
        }, rowId)
    await expect.poll(order).toBe(true)

    // No longer true: it moves to History, which opens on a click, and comes back.
    await panel.getByTestId(`${rowId}-history`).click()
    await expect(pinned.getByTestId(rowId)).toHaveCount(0)
    await panel.getByTestId('mixing-memory-section-history-toggle').click()
    const history = panel.getByTestId('mixing-memory-section-history')
    await history.getByTestId(`${rowId}-restore`).click()
    await expect(observations.getByTestId(rowId)).toBeVisible()
    await expect(history.getByTestId(rowId)).toHaveCount(0)

    // Delete, behind a confirm: gone for good.
    await observations.getByTestId(`${rowId}-delete`).click()
    const confirm = page.getByTestId('mixing-memory-confirm')
    await expect(confirm).toContainText('cut at 80 Hz')
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(panel.getByTestId(rowId)).toHaveCount(0)
    expect((await consoleRows(request)).some((r) => r.id === row.id)).toBe(
      false,
    )
  })

  test('a sound note is added in the dialog its icon opens, counted there and on the strip', async ({
    page,
    request,
  }) => {
    const text = `Lead Vox sounds boomy in the back rows (${Date.now()})`
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/13-select').click()
    const open = page.getByTestId('mixing-detail-notes')
    await expect(page.getByTestId('mixing-notes-strip')).toHaveCount(0)
    await open.click()
    const dialog = page.getByRole('dialog', { name: 'Sound notes · Lead Vox' })
    const notes = dialog.getByTestId('mixing-notes-strip')
    await notes.getByTestId('mixing-note-add-text').fill(text)
    await notes.getByTestId('mixing-note-add-submit').click()

    await expect.poll(() => leadVoxNote(request, text)).toBeTruthy()
    const added = await leadVoxNote(request, text)
    if (!added) throw new Error('the note was not saved')
    const noteId = `mixing-note-${added.id}`

    // Newest first, and how many on the strip and on the icon.
    await expect(notes.locator('li').first()).toHaveAttribute(
      'data-testid',
      noteId,
    )
    await expect(notes.getByTestId(noteId)).toContainText('Heard · You')
    await expect(page.getByTestId('mixing-note-mark-channel:13')).toBeVisible()

    const count = (
      await tool<SoundNote[]>(request, 'sound_notes_get', {
        strip: 'channel:13',
      })
    ).length
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(open).toHaveAccessibleName(`Sound notes ${count}`)
    await expect(open).toHaveText(`Sound notes${count}`)

    // Deleted in the dialog: gone everywhere.
    await open.click()
    await page.getByTestId(`${noteId}-delete`).click()
    await expect(page.getByTestId(noteId)).toHaveCount(0)
    const left = await tool<SoundNote[]>(request, 'sound_notes_get', {
      strip: 'channel:13',
    })
    if (left.length === 0) {
      await expect(page.getByTestId('mixing-note-mark-channel:13')).toHaveCount(
        0,
      )
    }
  })
})
