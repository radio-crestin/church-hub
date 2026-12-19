import {
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
} from '@church-hub/permissions'
import {
  type APIRequestContext,
  type Browser,
  expect,
  test,
} from '@playwright/test'

/**
 * On the program page: the worship team removes an item and adds a song,
 * each only as a proposal, and the program stays as it is; a worship team
 * lead sees them waiting (a count in the list too), approves one and the
 * program has it; an admin rejects the other with a reason, and the
 * proposer, on their open page, sees both answers. With several waiting, the
 * lead approves them all at once.
 */

const uniq = `${Date.now()}`
// The Worship team and Worship team lead accounts' own permissions.
const PROPOSER = [...WORSHIP_TEAM_ACCOUNT.permissions]
const APPROVER = [...WORSHIP_TEAM_LEAD_ACCOUNT.permissions]

const users: number[] = []
const songs: number[] = []
const programs: number[] = []
let programId = 0

async function newUser(request: APIRequestContext, permissions: string[]) {
  const created = await request.post('/api/users', {
    data: {
      name: `E2E Program proposals ${users.length} ${uniq}`,
      permissions,
    },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const id = (await created.json()).data.user.id as number
  users.push(id)
  return id
}

async function newSong(request: APIRequestContext, title: string) {
  const song = await request.post('/api/songs', {
    data: { title, slides: [{ content: 'Aleluia', sortOrder: 0 }] },
  })
  expect(song.ok(), await song.text()).toBe(true)
  const id = (await song.json()).data.id as number
  songs.push(id)
  return id
}

async function signedInPage(browser: Browser, userId: number) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok(), await login.text()).toBe(true)
  return { context, page: await context.newPage() }
}

async function newProgram(request: APIRequestContext, songIds: number[]) {
  const program = await request.post('/api/schedules', {
    data: { title: `E2E Program proposals ${programs.length} ${uniq}` },
  })
  const id = (await program.json()).data.id as number
  programs.push(id)
  for (const songId of songIds) {
    await request.post(`/api/schedules/${id}/items`, { data: { songId } })
  }
  return id
}

async function songIds(request: APIRequestContext, id = programId) {
  const response = await request.get(`/api/schedules/${id}`)
  return (
    (await response.json()).data.items as { songId: number | null }[]
  ).map((item) => item.songId)
}

test.afterAll(async ({ request }) => {
  for (const id of programs) await request.delete(`/api/schedules/${id}`)
  for (const id of songs)
    await request.delete(`/api/songs/${id}`).catch(() => {})
  for (const id of users)
    await request.delete(`/api/users/${id}`).catch(() => {})
})

test('the worship team proposes, a lead approves one, an admin rejects the other', async ({
  browser,
  page: adminPage,
  request,
}) => {
  test.setTimeout(180_000)
  const first = await newSong(request, `E2E Proposals first ${uniq}`)
  const second = await newSong(request, `E2E Proposals second ${uniq}`)
  const proposedTitle = `E2E Proposals new ${uniq}`
  const proposed = await newSong(request, proposedTitle)
  programId = await newProgram(request, [first, second])
  const teamId = await newUser(request, PROPOSER)
  const leadId = await newUser(request, APPROVER)

  const team = await signedInPage(browser, teamId)
  await test.step('the worship team proposes removing the second song, with a note', async () => {
    await team.page.goto(`/schedules/${programId}`)
    const rows = team.page.getByTestId('schedule-item')
    await expect(rows).toHaveCount(2, { timeout: 15_000 })
    await rows.nth(1).getByTestId('schedule-item-options').click()
    await team.page.getByRole('button', { name: 'Propose removing' }).click()
    const dialog = team.page.getByTestId('propose-change-dialog')
    await expect(dialog).toContainText('Remove “E2E Proposals second')
    await dialog.getByTestId('propose-change-note').fill('Too long for Sunday')
    await dialog.getByRole('button', { name: 'Send proposal' }).click()
    await expect(dialog).toBeHidden()
  })

  await test.step('and proposes a song at the end', async () => {
    await team.page.getByTestId('schedule-propose-add').click()
    await team.page.getByTestId('schedule-propose-song').click()
    const picker = team.page.locator('dialog[open]')
    await picker.getByTestId('song-picker-search').fill(proposedTitle)
    await picker
      .getByTestId('song-picker-row')
      .filter({ hasText: proposedTitle })
      .click()
    const dialog = team.page.getByTestId('propose-change-dialog')
    await expect(dialog).toContainText(`Add “${proposedTitle}” at the end`)
    await dialog.getByRole('button', { name: 'Send proposal' }).click()
    await expect(dialog).toBeHidden()
  })

  await test.step('the program is unchanged; the proposer sees both waiting', async () => {
    expect(await songIds(request)).toEqual([first, second])
    const mine = team.page.getByTestId('program-proposals-panel')
    await expect(mine.getByTestId('program-proposal')).toHaveCount(2)
    await expect(
      mine.locator('[data-testid="program-proposal"][data-state="waiting"]'),
    ).toHaveCount(2)
  })

  const lead = await signedInPage(browser, leadId)
  await test.step('the lead sees a count in the list, and both on the program', async () => {
    await lead.page.goto('/schedules')
    await expect(
      lead.page
        .getByRole('button')
        .filter({ hasText: `E2E Program proposals 0 ${uniq}` })
        .getByTestId('program-proposals-count'),
    ).toHaveText('2')
    await lead.page.goto(`/schedules/${programId}`)
    const panel = lead.page.getByTestId('program-proposals-panel')
    await expect(panel.getByTestId('program-proposal')).toHaveCount(2)
    await expect(panel).toContainText('Too long for Sunday')
  })

  await test.step('the lead approves the new song: the program has it', async () => {
    await lead.page
      .getByTestId('program-proposal')
      .filter({ hasText: proposedTitle })
      .getByTestId('program-proposal-approve')
      .click()
    await expect.poll(() => songIds(request)).toEqual([first, second, proposed])
    await expect(lead.page.getByTestId('schedule-item')).toHaveCount(3)
  })

  await test.step('an admin rejects the removal with a reason', async () => {
    await adminPage.goto(`/schedules/${programId}`)
    const row = adminPage
      .getByTestId('program-proposal')
      .filter({ hasText: 'E2E Proposals second' })
    await row.getByTestId('program-proposal-reject').click()
    await row
      .getByTestId('program-proposal-reason')
      .fill('We need it this week')
    await row.getByTestId('program-proposal-reject-confirm').click()
    await expect(adminPage.getByTestId('program-proposals-panel')).toBeHidden()
    expect(await songIds(request)).toEqual([first, second, proposed])
  })

  await test.step('the proposer, on their open page, sees both answers and the new song', async () => {
    const mine = team.page.getByTestId('program-proposals-panel')
    await expect(
      mine.locator('[data-testid="program-proposal"][data-state="approved"]'),
    ).toHaveCount(1)
    const rejected = mine.locator(
      '[data-testid="program-proposal"][data-state="rejected"]',
    )
    await expect(rejected).toContainText('We need it this week')
    await expect(team.page.getByTestId('schedule-item')).toHaveCount(3)
  })

  await team.context.close()
  await lead.context.close()
})

test('with several changes waiting, the lead approves them all at once', async ({
  browser,
  request,
}) => {
  const first = await newSong(request, `E2E Approve all first ${uniq}`)
  const second = await newSong(request, `E2E Approve all second ${uniq}`)
  const added = await newSong(request, `E2E Approve all added ${uniq}`)
  const id = await newProgram(request, [first, second])
  const [, secondItem] = (
    await (await request.get(`/api/schedules/${id}`)).json()
  ).data.items as { id: number }[]
  const team = await signedInPage(browser, await newUser(request, PROPOSER))
  const lead = await signedInPage(browser, await newUser(request, APPROVER))
  const propose = async (change: Record<string, unknown>) => {
    const sent = await team.context.request.post(
      `/api/schedules/${id}/proposals`,
      { data: { change } },
    )
    expect(sent.status(), await sent.text()).toBe(201)
  }

  await test.step('with one change waiting, there is no Approve all', async () => {
    await propose({ kind: 'add', item: { kind: 'song', songId: added } })
    await lead.page.goto(`/schedules/${id}`)
    const panel = lead.page.getByTestId('program-proposals-panel')
    await expect(panel.getByTestId('program-proposal')).toHaveCount(1)
    await expect(
      panel.getByTestId('program-proposals-approve-all'),
    ).toHaveCount(0)
  })

  await test.step('a second one brings it; it applies both and the panel empties', async () => {
    await propose({ kind: 'remove', itemId: secondItem.id })
    const panel = lead.page.getByTestId('program-proposals-panel')
    await expect(panel.getByTestId('program-proposal')).toHaveCount(2)
    await panel.getByRole('button', { name: 'Approve all' }).click()
    await expect(lead.page.getByText('2 changes approved')).toBeVisible()
    await expect(panel).toBeHidden()
    expect(await songIds(request, id)).toEqual([first, added])
    await expect(lead.page.getByTestId('schedule-item')).toHaveCount(2)
  })

  await team.context.close()
  await lead.context.close()
})
