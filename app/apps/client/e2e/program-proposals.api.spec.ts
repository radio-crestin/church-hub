import {
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
} from '@church-hub/permissions'
import {
  type APIRequestContext,
  expect,
  type PlaywrightWorkerArgs,
  test,
} from '@playwright/test'

/**
 * Changes proposed to a program, through the API: who may propose
 * (`programs.propose`) sends one and the program stays as it is; who may
 * approve (`programs.approve`) applies it (add, remove, move, swap, a
 * song's key) or rejects it with a reason the proposer reads. A change
 * whose item is gone since is refused, a proposal is answered once, a lead
 * approves all of a program's at once, and
 * neither side can do the other's part. Each test makes its own accounts
 * and program.
 */

test.describe.configure({ mode: 'serial' })

type Playwright = PlaywrightWorkerArgs['playwright']

interface ProgramProposal {
  id: string
  scheduleId: number
  change: Record<string, unknown> & { kind: string }
  note: string | null
  state: string
  reason: string | null
  decidedBy: string | null
}

interface Item {
  id: number
  songId: number | null
  keyLine: string | null
}

// The Worship team and Worship team lead accounts' own permissions.
const PROPOSER = [...WORSHIP_TEAM_ACCOUNT.permissions]
const APPROVER = [...WORSHIP_TEAM_LEAD_ACCOUNT.permissions]

const madeUsers: number[] = []
const madeSongs: number[] = []
const madePrograms: number[] = []
const uniq = () => `${Date.now()} ${Math.random().toString(36).slice(2, 7)}`

async function signedInUser(
  playwright: Playwright,
  admin: APIRequestContext,
  permissions: string[],
) {
  const name = `E2E program proposals ${uniq()}`
  const created = await admin.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const id = (await created.json()).data.user.id as number
  madeUsers.push(id)
  const context = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
  const login = await context.post('/api/auth/login', { data: { userId: id } })
  expect(login.ok(), await login.text()).toBe(true)
  return { id, name, context }
}

async function newSong(admin: APIRequestContext, title: string) {
  const response = await admin.post('/api/songs', {
    data: {
      title: `E2E ${title} ${uniq()}`,
      keyLine: 'D',
      slides: [{ content: '<p>A line</p>', sortOrder: 0 }],
    },
  })
  expect(response.ok(), await response.text()).toBe(true)
  const song = (await response.json()).data as { id: number; title: string }
  madeSongs.push(song.id)
  return song
}

/** A program of three songs, its items in order. */
async function newProgram(admin: APIRequestContext) {
  const created = await admin.post('/api/schedules', {
    data: { title: `E2E Program proposals ${uniq()}` },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const id = (await created.json()).data.id as number
  madePrograms.push(id)
  for (const title of ['First', 'Second', 'Third']) {
    const song = await newSong(admin, title)
    const added = await admin.post(`/api/schedules/${id}/items`, {
      data: { songId: song.id },
    })
    expect(added.ok(), await added.text()).toBe(true)
  }
  return id
}

async function items(admin: APIRequestContext, programId: number) {
  const response = await admin.get(`/api/schedules/${programId}`)
  return (await response.json()).data.items as Item[]
}

async function propose(
  proposer: APIRequestContext,
  programId: number,
  change: Record<string, unknown>,
  note?: string,
) {
  const response = await proposer.post(
    `/api/schedules/${programId}/proposals`,
    {
      data: { change, note },
    },
  )
  expect(response.status(), await response.text()).toBe(201)
  return (await response.json()).data as ProgramProposal
}

test.afterAll(async ({ request }) => {
  for (const id of madePrograms) {
    await request.delete(`/api/schedules/${id}`).catch(() => {})
  }
  for (const id of madeSongs) {
    await request.delete(`/api/songs/${id}`).catch(() => {})
  }
  for (const id of madeUsers) {
    await request.delete(`/api/users/${id}`).catch(() => {})
  }
})

test('a proposed song waits, a lead approves it, and the program has it', async ({
  playwright,
  request,
}) => {
  const programId = await newProgram(request)
  const team = await signedInUser(playwright, request, PROPOSER)
  const lead = await signedInUser(playwright, request, APPROVER)
  const before = await items(request, programId)
  const song = await newSong(request, 'Proposed')

  const proposal =
    await test.step('the worship team proposes a song after the first item', async () => {
      const sent = await propose(
        team.context,
        programId,
        {
          kind: 'add',
          item: { kind: 'song', songId: song.id },
          afterItemId: before[0].id,
        },
        'The congregation asked for it',
      )
      expect(sent.state).toBe('waiting')
      expect(sent.change).toMatchObject({
        title: song.title,
        afterItemId: before[0].id,
      })
      return sent
    })

  await test.step('the program is left as it was', async () => {
    expect((await items(request, programId)).map((item) => item.id)).toEqual(
      before.map((item) => item.id),
    )
  })

  await test.step('the lead sees it waiting, on the program and in all programs', async () => {
    const onProgram = await lead.context.get(
      `/api/schedules/${programId}/proposals?state=waiting`,
    )
    expect(
      ((await onProgram.json()).data as ProgramProposal[]).map((p) => p.id),
    ).toEqual([proposal.id])
    const all = await lead.context.get('/api/program-proposals?state=waiting')
    expect(
      ((await all.json()).data as ProgramProposal[]).map((p) => p.id),
    ).toContain(proposal.id)
  })

  await test.step('the lead approves it: the song is in the program after the first item', async () => {
    const approved = await lead.context.post(
      `/api/program-proposals/${proposal.id}/approve`,
    )
    expect(approved.status(), await approved.text()).toBe(200)
    expect((await approved.json()).data.state).toBe('approved')
    const after = await items(request, programId)
    expect(after.map((item) => item.songId)).toEqual([
      before[0].songId,
      song.id,
      before[1].songId,
      before[2].songId,
    ])
  })

  await test.step('it is answered once', async () => {
    const again = await lead.context.post(
      `/api/program-proposals/${proposal.id}/approve`,
    )
    expect(again.status()).toBe(409)
  })

  await test.step('the proposer sees it approved', async () => {
    const mine = await team.context.get(`/api/schedules/${programId}/proposals`)
    const [own] = (await mine.json()).data as ProgramProposal[]
    expect(own).toMatchObject({ id: proposal.id, state: 'approved' })
  })
})

test('an admin rejects a proposal with a reason, and the proposer reads it', async ({
  playwright,
  request,
}) => {
  const programId = await newProgram(request)
  const team = await signedInUser(playwright, request, PROPOSER)
  const before = await items(request, programId)
  const proposal = await propose(team.context, programId, {
    kind: 'remove',
    itemId: before[1].id,
  })

  const rejected = await request.post(
    `/api/program-proposals/${proposal.id}/reject`,
    { data: { reason: 'We sang it last week' } },
  )
  expect(rejected.status(), await rejected.text()).toBe(200)

  expect((await items(request, programId)).map((item) => item.id)).toEqual(
    before.map((item) => item.id),
  )
  const mine = await team.context.get(`/api/schedules/${programId}/proposals`)
  const [own] = (await mine.json()).data as ProgramProposal[]
  expect(own).toMatchObject({
    state: 'rejected',
    reason: 'We sang it last week',
  })
})

test('removing, moving, swapping a song and its key are applied when approved', async ({
  playwright,
  request,
}) => {
  const programId = await newProgram(request)
  const team = await signedInUser(playwright, request, PROPOSER)
  const [first, second, third] = await items(request, programId)
  const swapped = await newSong(request, 'Swapped in')
  const approve = async (proposal: ProgramProposal) => {
    const response = await request.post(
      `/api/program-proposals/${proposal.id}/approve`,
    )
    expect(response.status(), await response.text()).toBe(200)
  }

  await approve(
    await propose(team.context, programId, {
      kind: 'move',
      itemId: third.id,
      afterItemId: null,
    }),
  )
  expect((await items(request, programId)).map((item) => item.id)).toEqual([
    third.id,
    first.id,
    second.id,
  ])

  await approve(
    await propose(team.context, programId, {
      kind: 'replace',
      itemId: first.id,
      item: { kind: 'song', songId: swapped.id },
    }),
  )
  expect((await items(request, programId)).map((item) => item.songId)).toEqual([
    third.songId,
    swapped.id,
    second.songId,
  ])

  await approve(
    await propose(team.context, programId, {
      kind: 'remove',
      itemId: second.id,
    }),
  )
  await approve(
    await propose(team.context, programId, {
      kind: 'key',
      itemId: third.id,
      keyLine: 'Eb',
    }),
  )
  const after = await items(request, programId)
  expect(after.map((item) => item.songId)).toEqual([third.songId, swapped.id])
  expect(after[0].keyLine).toBe('Eb')
})

test('a stale proposal is refused and stays waiting', async ({
  playwright,
  request,
}) => {
  const programId = await newProgram(request)
  const team = await signedInUser(playwright, request, PROPOSER)
  const [, second] = await items(request, programId)
  const proposal = await propose(team.context, programId, {
    kind: 'move',
    itemId: second.id,
    afterItemId: null,
  })
  await request.delete(`/api/schedules/${programId}/items/${second.id}`)

  const approved = await request.post(
    `/api/program-proposals/${proposal.id}/approve`,
  )
  expect(approved.status()).toBe(409)
  const list = await request.get(`/api/schedules/${programId}/proposals`)
  expect(((await list.json()).data as ProgramProposal[])[0].state).toBe(
    'waiting',
  )
})

test('approve all applies every waiting change in order; a stale one stays waiting', async ({
  playwright,
  request,
}) => {
  const programId = await newProgram(request)
  const otherProgramId = await newProgram(request)
  const team = await signedInUser(playwright, request, PROPOSER)
  const lead = await signedInUser(playwright, request, APPROVER)
  const [first, second, third] = await items(request, programId)
  const song = await newSong(request, 'Approved with the rest')

  const add = await propose(team.context, programId, {
    kind: 'add',
    item: { kind: 'song', songId: song.id },
    afterItemId: first.id,
  })
  const remove = await propose(team.context, programId, {
    kind: 'remove',
    itemId: second.id,
  })
  // Sent twice: once the first is applied, the second is stale.
  const removeAgain = await propose(team.context, programId, {
    kind: 'remove',
    itemId: second.id,
  })
  const [otherFirst] = await items(request, otherProgramId)
  const elsewhere = await propose(team.context, otherProgramId, {
    kind: 'remove',
    itemId: otherFirst.id,
  })
  const approveAll = (context: APIRequestContext) =>
    context.post(`/api/schedules/${programId}/proposals/approve`)

  await test.step('the worship team may not approve them', async () => {
    expect((await approveAll(team.context)).status()).toBe(403)
  })

  await test.step('the lead approves all: the changes apply oldest first, the stale one waits', async () => {
    const response = await approveAll(lead.context)
    expect(response.status(), await response.text()).toBe(200)
    const { approved, stale } = (await response.json()).data as {
      approved: ProgramProposal[]
      stale: ProgramProposal[]
    }
    expect(approved.map((p) => [p.id, p.state])).toEqual([
      [add.id, 'approved'],
      [remove.id, 'approved'],
    ])
    expect(stale.map((p) => p.id)).toEqual([removeAgain.id])
    expect((await items(request, programId)).map((i) => i.songId)).toEqual([
      first.songId,
      song.id,
      third.songId,
    ])
  })

  await test.step('the stale one and another program’s stay waiting', async () => {
    const waiting = await lead.context.get(
      '/api/program-proposals?state=waiting',
    )
    const ids = ((await waiting.json()).data as ProgramProposal[]).map(
      (p) => p.id,
    )
    expect(ids).toContain(removeAgain.id)
    expect(ids).toContain(elsewhere.id)
    expect(ids).not.toContain(add.id)
  })
})

test('each side keeps to its part: no direct edit, no approving, own proposals only', async ({
  playwright,
  request,
}) => {
  const programId = await newProgram(request)
  const team = await signedInUser(playwright, request, PROPOSER)
  const other = await signedInUser(playwright, request, PROPOSER)
  const lead = await signedInUser(playwright, request, APPROVER)
  const [first] = await items(request, programId)
  const song = await newSong(request, 'Direct')

  await test.step('the server refuses the worship team’s direct edits', async () => {
    const add = await team.context.post(`/api/schedules/${programId}/items`, {
      data: { songId: song.id },
    })
    expect(add.status()).toBe(403)
    const remove = await team.context.delete(
      `/api/schedules/${programId}/items/${first.id}`,
    )
    expect(remove.status()).toBe(403)
    const create = await team.context.post('/api/schedules', {
      data: { title: `E2E refused ${uniq()}` },
    })
    expect(create.status()).toBe(403)
  })

  const proposal = await propose(team.context, programId, {
    kind: 'remove',
    itemId: first.id,
  })

  await test.step('a proposer neither approves nor sees another’s', async () => {
    const approve = await team.context.post(
      `/api/program-proposals/${proposal.id}/approve`,
    )
    expect(approve.status()).toBe(403)
    const theirs = await other.context.get(
      `/api/schedules/${programId}/proposals`,
    )
    expect((await theirs.json()).data).toEqual([])
    const withdraw = await other.context.delete(
      `/api/program-proposals/${proposal.id}`,
    )
    expect(withdraw.status()).toBe(404)
  })

  await test.step('a lead without propose does not propose', async () => {
    const response = await lead.context.post(
      `/api/schedules/${programId}/proposals`,
      { data: { change: { kind: 'remove', itemId: first.id } } },
    )
    expect(response.status()).toBe(403)
  })

  await test.step('the proposer withdraws their own while it waits', async () => {
    const withdraw = await team.context.delete(
      `/api/program-proposals/${proposal.id}`,
    )
    expect(withdraw.status()).toBe(200)
    const approve = await lead.context.post(
      `/api/program-proposals/${proposal.id}/approve`,
    )
    expect(approve.status()).toBe(409)
  })

  await test.step('a malformed change is refused', async () => {
    const response = await team.context.post(
      `/api/schedules/${programId}/proposals`,
      { data: { change: { kind: 'remove', itemId: 999999999 } } },
    )
    expect(response.status()).toBe(404)
    const bad = await team.context.post(
      `/api/schedules/${programId}/proposals`,
      {
        data: { change: { kind: 'rename' } },
      },
    )
    expect(bad.status()).toBe(400)
  })
})

test('a proposal’s card shows in the chat to the lead, with its state', async ({
  playwright,
  request,
}) => {
  const programId = await newProgram(request)
  const team = await signedInUser(playwright, request, PROPOSER)
  const lead = await signedInUser(playwright, request, APPROVER)
  const [first] = await items(request, programId)
  const proposal = await propose(team.context, programId, {
    kind: 'remove',
    itemId: first.id,
  })
  const rooms = (await (await lead.context.get('/api/chat/rooms')).json())
    .data as { id: number }[]
  const firstRoom = Math.min(...rooms.map((room) => room.id))
  const page = await (
    await lead.context.get(`/api/chat/rooms/${firstRoom}/messages`)
  ).json()
  expect(
    (page.data as { proposalId: string | null }[]).some(
      (message) => message.proposalId === proposal.id,
    ),
  ).toBe(true)
  expect(
    (page.programProposals as ProgramProposal[]).find(
      (card) => card.id === proposal.id,
    ),
  ).toMatchObject({ state: 'waiting', scheduleId: programId })
})
