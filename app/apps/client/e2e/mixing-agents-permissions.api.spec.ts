import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, request as playwrightRequest, test } from '@playwright/test'

import { createUser, loginToken } from './helpers/mixing-user'
import { rawRequest } from './helpers/raw-request'

/**
 * Who may change the computer through the mixing tools (CH-290): a caller
 * with only view rights (a cookie-less request from this computer, a viewer
 * account) reads, but never installs, removes, opens folders or starts a
 * recording; only an administrator turns installs on; and the file Python
 * scripts connect with follows a new agent token and stays its owner's.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

/** A request from this computer with no credentials at all: view rights only. */
function anonymous() {
  // A new context inherits the config's storageState: the super admin's cookie.
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

test.describe('Mixing: what each caller may do with the agent tools', () => {
  test.describe.configure({ mode: 'serial' })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/app_python_settings', {
      data: { allowed: true },
    })
  })

  test('view rights read the environment but change nothing on this computer', async () => {
    const viewer = await anonymous()
    try {
      const read = await viewer.post('/api/mixing/tools/python_env', {
        data: {},
      })
      expect(read.status(), await read.text()).toBe(200)

      const changes: [string, object][] = [
        ['rust_env', { remove: true }],
        ['rust_env', { install: true }],
        ['python_env', { install: true }],
        ['python_env', { reinstall: true }],
        ['workspace_open', { kind: 'mixer', deviceId: 'practice' }],
        ['osc_start_rta_recording', {}],
        ['osc_stop_rta_recording', {}],
      ]
      for (const [name, input] of changes) {
        const res = await viewer.post(`/api/mixing/tools/${name}`, {
          data: input,
        })
        expect(res.status(), `${name} ${JSON.stringify(input)}`).toBe(403)
      }
    } finally {
      await viewer.dispose()
    }
  })

  test('only an administrator turns installs on, not a person with setup rights', async ({
    request,
    baseURL,
  }) => {
    const admin = await request.post('/api/mixing/tools/app_python_settings', {
      data: {},
    })
    expect((await admin.json()).data.canAllow).toBe(true)

    const userId = await createUser(request, [
      'mixing.view',
      'mixing.control',
      'mixing.setup',
    ])
    const token = await loginToken(baseURL as string, userId)
    const call = (input: object) =>
      rawRequest(baseURL as string, '/api/mixing/tools/app_python_settings', {
        method: 'POST',
        headers: {
          Cookie: `user_auth=${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      })
    try {
      const settings = await call({})
      expect(settings.status).toBe(200)
      expect(JSON.parse(settings.body).data.canAllow).toBe(false)

      const refused = await call({ allowed: true })
      expect(refused.status).toBe(403)
      expect(refused.body).toContain('Only an administrator')
      // Nor do they install anything, though installs are on: that runs
      // other people's code on this computer.
      for (const [tool, data] of [
        ['python_env', { install: true }],
        ['python_env', { reinstall: true }],
        ['python_install', { packages: ['madmom'], use: 'beats' }],
        ['rust_env', { install: true }],
        ['rust_env', { update: true }],
      ] as const) {
        const install = await rawRequest(
          baseURL as string,
          `/api/mixing/tools/${tool}`,
          {
            method: 'POST',
            headers: {
              Cookie: `user_auth=${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
          },
        )
        expect(install.status, tool).toBe(403)
        expect(install.body).toContain('Only an administrator')
      }
      // Turning it off stays open to them.
      expect((await call({ allowed: false })).status).toBe(200)
    } finally {
      await request.delete(`/api/users/${userId}`)
    }
  })

  test('a new agent token reaches Python scripts at once, in a file only its owner reads', async ({
    request,
  }) => {
    const env = await request.post('/api/mixing/tools/python_env', {
      data: {},
    })
    const { dir } = (await env.json()).data as { dir: string }
    const serverFile = join(dir, 'server.json')
    const tokenIn = () =>
      JSON.stringify(JSON.parse(readFileSync(serverFile, 'utf8')).env)

    const rotated = await request.post('/api/mixing/agents/token')
    expect(rotated.status()).toBe(200)
    const { token } = (await rotated.json()).data as { token: string }
    expect(tokenIn()).toContain(token)
    if (process.platform !== 'win32') {
      expect(statSync(serverFile).mode & 0o777).toBe(0o600)
    }
  })
})
