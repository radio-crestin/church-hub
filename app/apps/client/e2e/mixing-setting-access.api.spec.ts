import { type APIRequestContext, expect, test } from '@playwright/test'

import { rawRequest } from './helpers/raw-request'

/**
 * Who may write which setting, and which values a setting takes: an account
 * that may only mix sets the mix families (fader, mute, pan, EQ, dynamics,
 * gate, sends, insert, DCAs, mute groups) but not preamp gain, 48 V, routing
 * or the rest of the console's setup, neither directly, through a scene's
 * override, nor by undoing; routing, preamp gain and 48 V need a
 * confirmation and are never kept in a mix; a number setting takes only a
 * finite number, held to its range.
 */

type Request = APIRequestContext

const STAMP = Date.now()
const SCENE = `E2E Access ${STAMP}`
/** A channel no other spec touches. */
const CHANNEL = 28
const channel = { kind: 'channel', number: CHANNEL }
const consoleTarget = { kind: 'console' }

const eq = (value: unknown) => ({ target: channel, param: 'eq/1/g', value })
const HEADAMP_GAIN = {
  target: consoleTarget,
  param: 'headamp/000/gain',
  value: 0,
}
const PHANTOM = {
  target: consoleTarget,
  param: 'headamp/000/phantom',
  value: 'OFF',
}
const ROUTING = {
  target: consoleTarget,
  param: 'config/routing/IN/1-8',
  value: 0,
}
const CHANNEL_NAME = { target: channel, param: 'config/name', value: 'E2E' }

let token = ''
let userId = 0
let sceneId = 0

async function eqValue(request: Request) {
  const res = await request.get(`/api/mixing/settings?prefix=ch/${CHANNEL}`)
  const list = (await res.json()).data as { param: string; value: number }[]
  return list.find((one) => one.param === 'eq/1/g')?.value
}

async function defaultMix(request: Request) {
  const res = await request.get('/api/mixing/mixes')
  const mixes = (await res.json()).data as {
    scope: string
    values: { param: string }[]
  }[]
  return mixes.find((mix) => mix.scope === 'default')
}

/** A request as the account that may only mix. */
function asMixer(
  baseURL: string,
  method: string,
  path: string,
  body?: unknown,
) {
  return rawRequest(baseURL, path, {
    method,
    headers: { 'X-User-Auth': token, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

/** A body sent as written: JSON allows 1e999 (Infinity) and numeric text. */
const applyRaw = (request: Request, body: string) =>
  request.post('/api/mixing/apply', {
    data: body,
    headers: { 'Content-Type': 'application/json' },
  })

test.describe.configure({ mode: 'serial' })

test.describe('Mixing setting access', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await res.json()).data.state).toBe('connected')
    const created = await request.post('/api/users', {
      data: {
        name: `E2E mix only ${STAMP}`,
        permissions: ['mixing.use'],
      },
    })
    expect(created.ok(), await created.text()).toBe(true)
    const { user, token: userToken } = (await created.json()).data
    token = userToken
    userId = user.id
    const scene = await request.post('/api/livestream/obs/scenes', {
      data: { sceneName: SCENE },
    })
    sceneId = (await scene.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/mixing/mixes/scene/${encodeURIComponent(SCENE)}`)
    await request.delete(`/api/livestream/obs/scenes/${sceneId}`)
    await request.delete(`/api/users/${userId}`)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('an account that may only mix sets the mix, never the setup: directly, through an override, an undo or capturing the default mix', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    await test.step('directly', async () => {
      const apply = (change: unknown) =>
        asMixer(base, 'POST', '/api/mixing/apply', { changes: [change] })
      expect((await apply(eq(2))).status).toBe(200)
      expect(
        (await apply({ target: consoleTarget, param: 'dca/1/on', value: 'ON' }))
          .status,
      ).toBe(200)
      for (const change of [HEADAMP_GAIN, PHANTOM, ROUTING, CHANNEL_NAME]) {
        const refused = await apply(change)
        expect(refused.status, change.param).toBe(403)
        // A confirmation doesn't stand in for the permission.
        const confirmed = await asMixer(base, 'POST', '/api/mixing/apply', {
          changes: [change],
          confirm: true,
        })
        expect(confirmed.status, change.param).toBe(403)
      }
    })

    await test.step("through a scene's override or an undo", async () => {
      const layer = `/api/mixing/mixes/scene/${encodeURIComponent(SCENE)}`
      expect(
        (await asMixer(base, 'PATCH', layer, { set: [eq(-2)] })).status,
      ).toBe(200)
      for (const change of [HEADAMP_GAIN, PHANTOM, ROUTING, CHANNEL_NAME]) {
        const patched = await asMixer(base, 'PATCH', layer, { set: [change] })
        expect(patched.status, change.param).toBe(403)
        const saved = await asMixer(base, 'PUT', layer, {
          values: [eq(-2), change],
        })
        expect(saved.status, change.param).toBe(403)
      }

      // A setup value someone with setup saved: only setup removes it.
      const withName = await request.patch(layer, {
        data: { set: [CHANNEL_NAME] },
      })
      expect(withName.status(), await withName.text()).toBe(200)
      expect(
        (await asMixer(base, 'PATCH', layer, { remove: [CHANNEL_NAME] }))
          .status,
      ).toBe(403)
      expect(
        (await asMixer(base, 'PUT', layer, { values: [eq(-2)] })).status,
      ).toBe(403)
      expect((await asMixer(base, 'DELETE', layer)).status).toBe(403)

      // Undoing a setup change writes the setup back.
      const renamed = await request.post('/api/mixing/apply', {
        data: { changes: [{ ...CHANNEL_NAME, value: 'E2E renamed' }] },
      })
      expect(renamed.status(), await renamed.text()).toBe(200)
      const changes = (await (await request.get('/api/mixing/changes')).json())
        .data.changes as { id: number; groupId: string }[]
      const [latest] = changes
      expect(
        (
          await asMixer(
            base,
            'POST',
            `/api/mixing/changes/${latest?.id}/undo`,
            {},
          )
        ).status,
      ).toBe(403)
      expect(
        (
          await asMixer(
            base,
            'POST',
            `/api/mixing/changes/groups/${latest?.groupId}/undo`,
            {},
          )
        ).status,
      ).toBe(403)
    })

    await test.step('by capturing the default mix', async () => {
      const capture = (body: unknown) =>
        asMixer(base, 'POST', '/api/mixing/mixes/default/capture', body)
      const saved = (await defaultMix(request))?.values
      const withName = await request.put('/api/mixing/mixes/default', {
        data: { values: [eq(-2), CHANNEL_NAME] },
      })
      expect(withName.status(), await withName.text()).toBe(200)
      try {
        // Leaving the setup value out would drop it; naming it would capture it.
        expect((await capture({ params: [eq(-2)] })).status).toBe(403)
        expect((await capture({ params: [CHANNEL_NAME] })).status).toBe(403)
        expect((await capture({ params: [eq(-2), CHANNEL_NAME] })).status).toBe(
          403,
        )
        expect((await capture({})).status).toBe(403)
        const kept = (await defaultMix(request))?.values ?? []
        expect(kept.map((value) => value.param)).toContain('config/name')
      } finally {
        if (saved?.length) {
          await request.put('/api/mixing/mixes/default', {
            data: { values: saved },
          })
        } else {
          await request.delete('/api/mixing/mixes/default')
        }
      }
    })
  })

  test('routing, preamp gain and 48 V need a confirmation and stay out of mixes; a number takes only a finite number, held to its range', async ({
    request,
  }) => {
    for (const change of [HEADAMP_GAIN, PHANTOM, ROUTING]) {
      const unconfirmed = await request.post('/api/mixing/apply', {
        data: { changes: [change] },
      })
      expect(unconfirmed.status(), change.param).toBe(409)
      expect((await unconfirmed.json()).code).toBe('confirm_required')
      const confirmed = await request.post('/api/mixing/apply', {
        data: { changes: [change], confirm: true },
      })
      expect(confirmed.status(), await confirmed.text()).toBe(200)
      const kept = await request.patch(
        `/api/mixing/mixes/scene/${encodeURIComponent(SCENE)}`,
        { data: { set: [change] } },
      )
      expect(kept.status(), change.param).toBe(400)
    }

    const target = JSON.stringify(channel)
    for (const value of ['1e999', '-1e999', '"3"', 'null', 'true']) {
      const refused = await applyRaw(
        request,
        `{"changes":[{"target":${target},"param":"eq/1/g","value":${value}}]}`,
      )
      expect(refused.status(), value).toBe(400)
      const level = await applyRaw(
        request,
        `{"changes":[{"target":${target},"param":"level","value":${value}}]}`,
      )
      expect(level.status(), `level ${value}`).toBe(400)
    }
    // A choice takes its name or its position, never numeric text.
    const choice = await applyRaw(
      request,
      `{"changes":[{"target":${target},"param":"dyn/on","value":"1"}]}`,
    )
    expect(choice.status()).toBe(400)

    const held = await request.post('/api/mixing/apply', {
      data: { changes: [eq(99)] },
    })
    expect(held.status(), await held.text()).toBe(200)
    expect(await eqValue(request)).toBeCloseTo(15, 1)
  })
})
