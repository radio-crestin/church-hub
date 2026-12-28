import { execFileSync } from 'node:child_process'
import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * The agents' Python on a computer that installed it while numpy 2.6.0 was
 * new (CH-421): uv had put a numba beside it that doesn't start, so librosa,
 * and every mix check with it, failed. The next version of Church Hub puts it
 * right by itself when it starts, and no library an agent adds later breaks it.
 *
 * With the real uv and the real packages, from this machine's uv cache
 * (seconds after the first time).
 */

test.skip(
  process.platform === 'win32',
  'uv is started through a shell script, to share its cache',
)

const server = new ExtraServer()
test.afterAll(() => server.dispose())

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
  // A person allowed installs, on the version before. No uv there: nothing installs yet.
  await server.start({ CHURCH_HUB_UV: 'false' })
  const before = await server.adminRequest()
  await tool(before, 'app_python_settings', { allowed: true })
  await expect
    .poll(async () => (await tool<PythonEnv>(before, 'python_env')).status)
    .toBe('failed')
  await before.dispose()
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
  writeFileSync(
    join(root, 'state.json'),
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

  const sharedUv = join(server.dataDir, 'uv-shared-cache')
  writeFileSync(
    sharedUv,
    '#!/bin/sh\nunset UV_CACHE_DIR UV_PYTHON_INSTALL_DIR\nexec uv "$@"\n',
  )
  chmodSync(sharedUv, 0o755)
  await server.start({ CHURCH_HUB_UV: sharedUv })
  const api = await server.adminRequest()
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

    await tool(api, 'python_install', {
      packages: ['numpy>=2.6'],
      use: 'the newest numpy',
    })
    expect(runLibrosa(python)).toContain('(1,')
  } finally {
    await api.dispose()
  }
})
