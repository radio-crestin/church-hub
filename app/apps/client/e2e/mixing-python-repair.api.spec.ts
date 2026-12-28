import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { hasUv } from './helpers/mixcheck-python'

/**
 * The agents' Python on a computer that installed it while numpy 2.6.0 was
 * new (CH-421): uv had put a numba beside it that doesn't start, so librosa,
 * and every mix check with it, failed. The next version of Church Hub puts it
 * right by itself once an agent needs it, never just because it starts
 * (CH-413), and no library an agent adds later breaks it.
 * An update that can't finish leaves Python as it was, for the next start.
 *
 * With the real uv and the real packages, from this machine's uv cache
 * (seconds after the first time).
 */

test.skip(
  process.platform === 'win32',
  'uv is started through a shell script, to share its cache',
)
test.skip(!hasUv(), 'needs uv to set up a Python')

const server = new ExtraServer()
test.afterAll(() => server.dispose())

/** The app's own library list and the versions it allows. */
const SHIPPED = fileURLToPath(new URL('../../server/python', import.meta.url))

const uv = (...args: string[]) =>
  execFileSync('uv', args, { stdio: 'pipe', timeout: 300_000 })

/** Starts librosa on numpy and numba, as a mix check does; throws when it can't. */
const runLibrosa = (python: string) =>
  execFileSync(
    python,
    [
      '-c',
      'import librosa, numpy; print(librosa.feature.rms(y=numpy.ones(4096)).shape)',
    ],
    { stdio: 'pipe', encoding: 'utf8', timeout: 120_000 },
  )

type PythonEnv = {
  status: string
  libraries: { name: string; version: string | null }[]
}

async function tool<T>(
  api: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await api.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

test('a Python whose numpy and numba do not go together is put right at the next start, and stays right', async () => {
  test.setTimeout(600_000)
  await server.start({ CHURCH_HUB_UV: 'false' })
  await server.stop()

  const root = join(server.dataDir, 'mixing', 'python')
  const venv = join(root, 'venv')
  const python = join(venv, 'bin', 'python')
  uv('venv', '--python', '3.12', venv)
  uv(
    ...['pip', 'install', '--python', python],
    ...['numpy==2.6.0', 'numba==0.63.0b1', 'librosa'],
  )
  expect(() => runLibrosa(python)).toThrow('row_stack')
  const state = join(root, 'state.json')
  writeFileSync(
    state,
    JSON.stringify({
      status: 'ready',
      python,
      versions: { numpy: '2.6.0' },
      failed: [],
      // Of v0.1.119's list of libraries.
      listHash: '99c727cc3a212ef3',
      updatedAt: new Date().toISOString(),
    }),
  )

  // The update's first start installs nothing: only an agent's need does.
  const saved = readFileSync(state, 'utf8')
  await server.start({ CHURCH_HUB_UV: 'false' })
  const looking = await server.adminRequest()
  expect((await tool<PythonEnv>(looking, 'python_env')).status).toBe('ready')
  await looking.dispose()
  expect(readFileSync(state, 'utf8')).toBe(saved)

  // Then it can't be installed: Python stays as it was, and the agent can go on.
  const offline = await server.agentRequest()
  await tool(offline, 'python_env')
  await expect
    .poll(() => JSON.parse(readFileSync(state, 'utf8')))
    .toMatchObject({ status: 'ready', error: expect.any(String) })
  expect((await tool<PythonEnv>(offline, 'python_env')).status).toBe('ready')
  await offline.dispose()
  await server.stop()

  // As installed on a Mac, in a folder with a space in its name, with a uv
  // from before 0.13 on the computer, which splits some paths there.
  const resources = join(server.dataDir, 'Church Hub.app', 'Resources')
  cpSync(SHIPPED, join(resources, 'python'), { recursive: true })
  const sharedUv = join(server.dataDir, 'uv-shared-cache')
  writeFileSync(
    sharedUv,
    '#!/bin/sh\nunset UV_CACHE_DIR UV_PYTHON_INSTALL_DIR\nexec uv tool run --from uv==0.12.24 uv "$@"\n',
  )
  chmodSync(sharedUv, 0o755)
  await server.start({
    CHURCH_HUB_UV: sharedUv,
    TAURI_MODE: 'true',
    CHURCH_HUB_RESOURCES_DIR: resources,
  })
  const api = await server.agentRequest()
  try {
    await expect
      .poll(
        async () => {
          const env = await tool<PythonEnv>(api, 'python_env')
          const numpy = env.libraries.find((l) => l.name === 'numpy')
          return `${env.status}, numpy ${numpy?.version}`
        },
        { timeout: 300_000 },
      )
      .toMatch(/^ready, numpy (?!2\.6\.0$)\d/)
    expect(runLibrosa(python)).toContain('(1,')

    // Too new for the numba there is, then too old for it.
    for (const spec of ['numpy>=2.6', 'llvmlite<0.50']) {
      await tool(api, 'python_install', { packages: [spec], use: 'a script' })
      expect(runLibrosa(python), spec).toContain('(1,')
    }
    // Removed again, what librosa needs of it stays.
    await tool(api, 'python_uninstall', { package: 'llvmlite' })
    expect(runLibrosa(python)).toContain('(1,')
  } finally {
    await api.dispose()
  }
})

/** Of v0.1.119's list of libraries. */
const HASH_BEFORE = '99c727cc3a212ef3'

test('a Python that works is left alone with installs turned off, and stays ready when the update is first tried offline', async () => {
  test.setTimeout(600_000)
  const computer = new ExtraServer(601)
  try {
    // Someone turned installs off on this computer.
    await computer.start({ CHURCH_HUB_UV: 'false' })
    const before = await computer.adminRequest()
    await tool(before, 'app_python_settings', { allowed: false })
    await before.dispose()
    await computer.stop()

    const root = join(computer.dataDir, 'mixing', 'python')
    const python = join(root, 'venv', 'bin', 'python')
    const state = join(root, 'state.json')
    const { core, extras } = JSON.parse(
      readFileSync(join(SHIPPED, 'libraries.json'), 'utf8'),
    ) as Record<'core' | 'extras', { name: string }[]>
    uv('venv', '--python', '3.12', join(root, 'venv'))
    uv(
      ...['pip', 'install', '--only-binary', ':all:', '--python', python],
      ...['--constraint', join(SHIPPED, 'constraints.txt')],
      ...[...core, ...extras].map((l) => l.name),
    )
    const saved = JSON.stringify({
      status: 'ready',
      python,
      versions: {},
      failed: [],
      listHash: HASH_BEFORE,
      updatedAt: new Date().toISOString(),
    })
    writeFileSync(state, saved)

    // No internet: whatever leaves this computer meets a closed port, and uv has nothing cached.
    const proxy = 'http://127.0.0.1:9'
    const offline = {
      CHURCH_HUB_UV: 'uv',
      ...{ HTTP_PROXY: proxy, HTTPS_PROXY: proxy, ALL_PROXY: proxy },
      NO_PROXY: 'localhost,127.0.0.1',
    }
    await computer.start(offline)
    const admin = await computer.adminRequest()
    const api = await computer.agentRequest()
    // An install writes its state as soon as the server starts it, before this answer.
    expect((await tool<PythonEnv>(api, 'python_env')).status).toBe('ready')
    expect(readFileSync(state, 'utf8')).toBe(saved)

    await tool(admin, 'app_python_settings', { allowed: true })
    await admin.dispose()
    await expect
      .poll(async () => (await tool<PythonEnv>(api, 'python_env')).status, {
        timeout: 120_000,
      })
      .not.toBe('installing')
    await api.dispose()
    const after = JSON.parse(readFileSync(state, 'utf8'))
    expect(after.listHash, 'the update checked it').not.toBe(HASH_BEFORE)
    expect(after.status, after.error).toBe('ready')
    expect(runLibrosa(python)).toContain('(1,')
  } finally {
    await computer.dispose()
  }
})
