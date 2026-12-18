import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'
import { TEST_USER_HOME } from '../playwright.config'

/**
 * The Changes area's agent tools (CH-280, review C-10): snapshots, console
 * backups and their .scn files, the change log's diffs and sessions, and
 * Church Hub's own data backups, each called through its REST twin
 * (`POST /api/mixing/tools/{name}`, the same function MCP calls) on the
 * practice mixer. Files are found and exported by id in the server's
 * stand-in home folder, never by a path the caller gives; a viewer reads
 * but changes nothing, and only an administrator restores or imports
 * Church Hub's data or changes its backup settings.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface Scene {
  id: number
  kind: 'snapshot' | 'backup'
  origin: string
  name: string
}

interface DiffEntry {
  target: { kind: string; number?: number }
  param: string
  before: unknown
  after: unknown
  count: number
}

interface DiffStrip {
  strip: string
  sections: { section: string; entries: DiffEntry[] }[]
}

interface RestoreResult {
  planned: DiffEntry[]
  groupId: string | null
  applied: number
  partial: boolean
}

interface UserFile {
  id: string
  name: string
  folder: string
  size: number
}

const PASSWORD = 'e2e-scene-tools-123'

/** A tool's result, checking its status. */
async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
  status = 200,
): Promise<T> {
  const res: APIResponse = await request.post(`/api/mixing/tools/${name}`, {
    data: input,
  })
  const body = await res.text()
  expect(res.status(), `${name} ${JSON.stringify(input)}: ${body}`).toBe(status)
  return JSON.parse(body).data as T
}

async function level(request: APIRequestContext, number: number) {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  return (await res.json()).data.channels[number - 1].level as number
}

async function setLevel(
  request: APIRequestContext,
  number: number,
  value: number,
) {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: [{ target: { kind: 'channel', number }, param: 'level', value }],
    },
  })
  expect(res.status(), await res.text()).toBe(200)
}

/** One strip's section of a grouped diff. */
const section = (diff: DiffStrip[], strip: string, name: string) =>
  diff
    .find((entry) => entry.strip === strip)
    ?.sections.find((entry) => entry.section === name)?.entries ?? []

/** A request from this computer with no credentials at all: view rights only. */
function anonymous() {
  // A new context inherits the config's storageState: the super admin's cookie.
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

test.describe('Mixing: the Changes area as agent tools', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    rmSync(TEST_USER_HOME, { recursive: true, force: true })
    mkdirSync(join(TEST_USER_HOME, 'Downloads'), { recursive: true })
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await request.put('/api/backup/config', { data: { localBackupPath: null } })
    await request.post('/api/mixing/disconnect')
    rmSync(TEST_USER_HOME, { recursive: true, force: true })
  })

  test('a snapshot is taken, compared, restored as one change set, read back as a session and undone', async ({
    request,
  }) => {
    const start = await level(request, 7)
    const snapshot = await tool<Scene>(request, 'osc_take_snapshot', {
      name: 'Before the sermon',
    })
    expect(snapshot).toMatchObject({
      kind: 'snapshot',
      name: 'Before the sermon',
    })

    const moved = start > -20 ? start - 6 : start + 6
    await setLevel(request, 7, moved)

    // Against now, grouped per strip and section; "current" first turns it around.
    const diff = await tool<DiffStrip[]>(request, 'osc_backup_diff', {
      from: snapshot.id,
    })
    const [fader] = section(diff, 'channel:7', 'mix')
    expect(fader).toMatchObject({ param: 'level', after: moved })
    expect(Number(fader?.before)).toBeCloseTo(start, 0)
    const back = await tool<DiffStrip[]>(request, 'osc_backup_diff', {
      from: 'current',
      to: snapshot.id,
    })
    expect(section(back, 'channel:7', 'mix')[0]?.before).toBe(moved)

    const dry = await tool<RestoreResult>(request, 'osc_restore_snapshot', {
      id: snapshot.id,
      dryRun: true,
    })
    expect(dry.groupId).toBeNull()
    expect(dry.planned.some((entry) => entry.param === 'level')).toBe(true)
    expect(await level(request, 7)).toBe(moved)

    const restored = await tool<RestoreResult>(
      request,
      'osc_restore_snapshot',
      {
        id: snapshot.id,
        reason: 'back to before the sermon',
      },
    )
    expect(restored.partial).toBe(false)
    expect(restored.groupId).toBeTruthy()
    expect(await level(request, 7)).toBeCloseTo(start, 0)

    // The restore's change set: in the sessions, read back, and its net diff.
    const sessions = await tool<{ groupId: string; changes: number }[]>(
      request,
      'osc_list_sessions',
      { sources: ['operator'], limit: 10 },
    )
    expect(sessions.map((set) => set.groupId)).toContain(restored.groupId)
    const session = await tool<{
      changes: { change: { param: string }; groupId: string }[]
      diff: DiffStrip[]
    }>(request, 'osc_read_session', { groupId: restored.groupId })
    expect(session.changes.length).toBeGreaterThan(0)
    expect(section(session.diff, 'channel:7', 'mix')[0]?.after).toBeCloseTo(
      start,
      0,
    )
    const net = await tool<DiffStrip[]>(request, 'osc_diff_changes', {
      groupId: restored.groupId,
    })
    expect(net).toEqual(session.diff)
    await tool(request, 'osc_read_session', {}, 400)

    // One undo takes the whole restore back.
    await tool(request, 'osc_undo_change', { groupId: restored.groupId })
    expect(await level(request, 7)).toBe(moved)

    // Pushing it writes it all again.
    const pushed = await tool<RestoreResult>(request, 'osc_push_snapshot', {
      id: snapshot.id,
    })
    expect(pushed.applied).toBeGreaterThan(0)
    expect(await level(request, 7)).toBeCloseTo(start, 0)
  })

  test('console backups are made, listed, renamed, saved as files and added back by id, never by a path', async ({
    request,
  }) => {
    const backup = await tool<Scene>(request, 'osc_backup_create', {
      name: 'Sunday',
    })
    expect(backup.kind).toBe('backup')
    const listed = await tool<Scene[]>(request, 'osc_backup_list')
    expect(listed.map((scene) => scene.id)).toContain(backup.id)
    expect(listed.every((scene) => scene.kind === 'backup')).toBe(true)
    const all = await tool<Scene[]>(request, 'osc_backup_list', { kind: 'all' })
    expect(all.some((scene) => scene.kind === 'snapshot')).toBe(true)

    const renamed = await tool<Scene>(request, 'osc_backup_update', {
      id: backup.id,
      name: 'Sunday morning',
    })
    expect(renamed.name).toBe('Sunday morning')

    const restored = await tool<RestoreResult>(request, 'osc_backup_restore', {
      id: backup.id,
      strips: ['ch/07'],
      dryRun: true,
    })
    expect(restored.groupId).toBeNull()

    // Exported into Documents/Church Hub/Mixing, twice without overwriting.
    const file = await tool<UserFile>(request, 'osc_backup_export', {
      id: backup.id,
    })
    expect(file).toMatchObject({
      id: 'church-hub/Sunday morning.scn',
      folder: 'church-hub',
    })
    const again = await tool<UserFile>(request, 'osc_export_snapshot', {
      id: backup.id,
    })
    expect(again.id).toBe('church-hub/Sunday morning 2.scn')
    const text = readFileSync(
      join(TEST_USER_HOME, 'Documents', 'Church Hub', 'Mixing', again.name),
      'utf8',
    )

    const files = await tool<UserFile[]>(request, 'osc_backup_files')
    expect(files.map((found) => found.id)).toEqual(
      expect.arrayContaining([file.id, again.id]),
    )
    expect(JSON.stringify(files)).not.toContain(TEST_USER_HOME)

    // Kept again, by its id or its text; nothing is written to the console.
    const imported = await tool<Scene>(request, 'osc_backup_import', {
      fileId: file.id,
    })
    expect(imported).toMatchObject({
      kind: 'backup',
      origin: 'import',
      name: 'Sunday morning',
    })
    const fromText = await tool<Scene>(request, 'osc_import_snapshot', {
      text,
      name: 'From the file',
    })
    expect(fromText).toMatchObject({ kind: 'snapshot', name: 'From the file' })

    // Only the files it found: no path, no way out of its folders.
    for (const fileId of [
      '../../etc/passwd',
      join(TEST_USER_HOME, 'Documents', 'Church Hub', 'Mixing', file.name),
      'church-hub/missing.scn',
    ]) {
      await tool(request, 'osc_backup_import', { fileId }, 404)
    }
    await tool(request, 'osc_backup_import', {}, 400)

    await tool(request, 'osc_backup_delete', { id: imported.id })
    await tool(request, 'osc_backup_delete', { id: imported.id }, 404)
  })

  test("Church Hub's own data backups: made in the backup folder, exported, found and added back by id", async ({
    request,
  }) => {
    await request.put('/api/backup/config', { data: { localBackupPath: null } })
    const before = await tool<{ settings: { folderSet: boolean } }>(
      request,
      'data_backup_list',
    )
    expect(before.settings.folderSet).toBe(false)
    const refused = await request.post('/api/mixing/tools/data_backup_create')
    expect(refused.status()).toBe(400)
    expect(await refused.text()).toContain('No backup folder')

    const folder = join(TEST_USER_HOME, 'church-backups')
    const set = await request.put('/api/backup/config', {
      data: { localBackupPath: folder },
    })
    expect(set.status(), await set.text()).toBe(200)

    const made = await tool<{ fileName: string }>(request, 'data_backup_create')
    const list = await tool<{
      settings: { folderSet: boolean }
      backups: { name: string }[]
    }>(request, 'data_backup_list')
    expect(list.settings.folderSet).toBe(true)
    expect(list.backups.map((backup) => backup.name)).toContain(made.fileName)
    expect(JSON.stringify(list)).not.toContain(TEST_USER_HOME)

    const exported = await tool<UserFile>(request, 'app_data_backup_export')
    expect(exported.folder).toBe('church-hub')
    expect(exported.name).toMatch(/^church-hub-backup-.*\.db$/)
    const files = await tool<UserFile[]>(request, 'app_data_backup_files')
    expect(files.map((file) => file.id)).toEqual(
      expect.arrayContaining([exported.id, `backups/${made.fileName}`]),
    )
    expect(JSON.stringify(files)).not.toContain(TEST_USER_HOME)

    const added = await tool<{ fileName: string }>(
      request,
      'app_data_backup_import',
      { fileId: exported.id },
    )
    expect(added.fileName).toBe(exported.name)
    await tool(request, 'app_data_backup_import', { fileId: exported.id }, 400)
    await tool(request, 'app_data_backup_import', { fileId: '../x.db' }, 400)

    const settings = await tool<{ maxBackups: number }>(
      request,
      'app_data_backup_settings',
      { keep: 7 },
    )
    expect(settings.maxBackups).toBe(7)
    // An administrator passes the gate; a file that isn't a backup is refused.
    await tool(
      request,
      'app_data_backup_restore',
      { fileName: 'notes.txt' },
      400,
    )
  })

  test('a viewer reads but changes nothing; only an administrator restores or imports the data, never an agent', async ({
    request,
    baseURL,
  }) => {
    const viewer = await anonymous()
    try {
      for (const name of [
        'osc_backup_list',
        'osc_backup_files',
        'osc_diff_changes',
        'osc_list_sessions',
        'data_backup_list',
        'app_data_backup_files',
      ]) {
        await tool(viewer, name)
      }
      const writes: [string, object][] = [
        ['osc_take_snapshot', {}],
        ['osc_restore_snapshot', { id: 1 }],
        ['osc_push_snapshot', { id: 1 }],
        ['osc_import_snapshot', { text: '/ch/01/mix ON 0' }],
        ['osc_export_snapshot', { id: 1 }],
        ['osc_backup_create', {}],
        ['osc_backup_update', { id: 1, name: 'x' }],
        ['osc_backup_diff', { from: 1 }],
        ['osc_backup_restore', { id: 1 }],
        ['osc_backup_import', { fileId: 'downloads/x.scn' }],
        ['osc_backup_delete', { id: 1 }],
        ['data_backup_create', {}],
        ['app_data_backup_export', {}],
        ['app_data_backup_import', { fileId: 'downloads/x.db' }],
        ['app_data_backup_restore', { fileName: 'x.db' }],
        ['app_data_backup_settings', {}],
      ]
      for (const [name, input] of writes) await tool(viewer, name, input, 403)

      const listed = await viewer.get('/api/mixing/tools')
      const names = ((await listed.json()).data as { name: string }[]).map(
        (entry) => entry.name,
      )
      expect(names).toContain('osc_backup_list')
      expect(names).not.toContain('osc_backup_restore')
    } finally {
      await viewer.dispose()
    }

    // A person who mixes, and an agent with its token: not administrators.
    const created = await request.post('/api/users', {
      data: {
        name: `E2E Scene tools ${Date.now()}`,
        permissions: ['mixing.view', 'mixing.control', 'mixing.setup'],
        password: PASSWORD,
      },
    })
    expect([200, 201]).toContain(created.status())
    const userId = (await created.json()).data.user.id as number
    try {
      const login = await rawRequest(baseURL as string, '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, password: PASSWORD }),
      })
      const cookie = [login.headers['set-cookie'] ?? []].flat().join('\n')
      const userToken = cookie.match(/user_auth=([^;]+)/)?.[1] as string
      const { token: agentToken } = (
        await (await request.get('/api/mixing/agents/connection')).json()
      ).data as { token: string }

      const callers: Record<string, string>[] = [
        { Cookie: `user_auth=${userToken}` },
        { Authorization: `Bearer ${agentToken}` },
      ]
      for (const auth of callers) {
        const call = (name: string, input: object) =>
          rawRequest(baseURL as string, `/api/mixing/tools/${name}`, {
            method: 'POST',
            headers: { ...auth, 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          })
        for (const [name, input] of [
          ['app_data_backup_restore', { fileName: 'x.db' }],
          ['app_data_backup_import', { fileId: 'downloads/x.db' }],
          ['app_data_backup_settings', { keep: 3 }],
        ] as const) {
          const refused = await call(name, input)
          expect(refused.status, `${name} ${Object.keys(auth)}`).toBe(403)
          expect(refused.body).toContain('Only an administrator')
        }
        // Mixing itself stays theirs: they list and back the console up.
        expect((await call('osc_backup_list', {})).status).toBe(200)
      }
    } finally {
      await request.delete(`/api/users/${userId}`)
    }
  })
})
