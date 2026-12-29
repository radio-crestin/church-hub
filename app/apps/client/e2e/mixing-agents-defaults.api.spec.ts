import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import {
  fakeCodexHeard,
  installFakeAgent,
  removeFakeAgents,
} from './helpers/fake-agents'
import { TEST_AGENTS_DIR } from '../playwright.config'

/**
 * What the mixing agents may do on an install nobody set up (CH-413): they
 * hear, through this computer's Codex and with no key, and run commands after
 * asking. The same on data from v0.1.119 that never touched the settings, or
 * had chosen a service without giving it a key. What someone turned off, or
 * set up with its key, stays as it was.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const server = new ExtraServer()
const start = () =>
  server.start({ CHURCH_HUB_TEST_AGENT_BIN_DIR: join(TEST_AGENTS_DIR, 'bin') })

/** The install as v0.1.119 left it, with these settings, then updated. */
async function updateFrom119(settings: Record<string, object>) {
  await server.stop()
  const db = new DatabaseSync(server.databasePath)
  try {
    for (const key of [
      'mixing_hearing',
      'mixing_agent_permissions',
      'live_translation_settings',
      'hear_through_codex_without_a_key_v1',
    ]) {
      db.prepare('DELETE FROM app_settings WHERE key = ?').run(key)
    }
    for (const [key, value] of Object.entries(settings)) {
      db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)').run(
        key,
        JSON.stringify(value),
      )
    }
  } finally {
    db.close()
  }
  await start()
}

async function call<T>(api: APIRequestContext, tool: string, input = {}) {
  const res = await api.post(`/api/mixing/tools/${tool}`, { data: input })
  expect(res.status(), `${tool}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function settings() {
  const admin = await server.adminRequest()
  const { allowed, provider } = await call<{
    allowed: boolean
    provider: string
  }>(admin, 'app_hearing_settings')
  const modes = await admin.get('/api/mixing/agents/permissions')
  const { claudeCode, codex } = (await modes.json()).data
  return { allowed, provider, claudeCode, codex }
}

/** A clip of the practice mixer, heard. */
async function hearsTheMixer() {
  const admin = await server.adminRequest()
  const connected = await admin.post('/api/mixing/connect', {
    data: { kind: 'practice' },
  })
  expect(connected.ok(), await connected.text()).toBe(true)
  const { id } = await call<{ id: string }>(admin, 'audio_capture', {
    channels: [1],
    seconds: 2,
  })
  const before = fakeCodexHeard().length
  const heard = await call<{ answer: string }>(admin, 'audio_hear', {
    captureId: id,
    track: 1,
    question: 'Is it muddy?',
    seconds: 1,
  })
  expect(heard.answer).toBe('Codex: warm, a little boxy.')
  expect(fakeCodexHeard()).toHaveLength(before + 1)
}

test.beforeAll(() => {
  removeFakeAgents()
  installFakeAgent('codex')
})

test.afterAll(async () => {
  await server.dispose()
  removeFakeAgents()
})

test('a new install: an agent hears the mixer without anything set up, and asks before a command', async () => {
  await start()
  expect(await settings()).toEqual({
    allowed: true,
    provider: 'codex',
    claudeCode: 'ask',
    codex: 'ask',
  })
  await hearsTheMixer()
})

test('from v0.1.119, a service chosen without its key hears through Codex now, and each command mode keeps what it allowed', async () => {
  await updateFrom119({
    mixing_hearing: { allowed: true, codex: true, provider: 'gemini' },
    mixing_agent_permissions: { claudeCode: 'plan', codex: 'full-access' },
  })
  expect(await settings()).toEqual({
    allowed: true,
    provider: 'codex',
    claudeCode: 'off',
    codex: 'free',
  })
  await hearsTheMixer()
})

test('from v0.1.119, hearing turned off stays off, and a mode that only took edits unasked asks', async () => {
  await updateFrom119({
    mixing_hearing: { allowed: false, provider: 'gemini' },
    mixing_agent_permissions: { claudeCode: 'accept-edits', codex: 'ask' },
  })
  expect(await settings()).toEqual({
    allowed: false,
    provider: 'codex',
    claudeCode: 'ask',
    codex: 'ask',
  })
})

test('from v0.1.119, hearing only turned on hears through Codex now, never with the key of Live translation', async () => {
  await updateFrom119({
    live_translation_settings: { geminiApiKey: 'e2e-key' },
    // As its switch alone saved it.
    mixing_hearing: {
      allowed: true,
      codex: true,
      provider: 'gemini',
      model: 'gemini-flash-latest',
      openrouterApiKey: '',
    },
  })
  expect(await settings()).toMatchObject({ allowed: true, provider: 'codex' })
})

test('from v0.1.119, where Codex was switched off no clip goes to it: Gemini goes on with its key, and without one hearing is off', async () => {
  const mixing_hearing = {
    allowed: true,
    codex: false,
    provider: 'gemini',
    model: 'gemini-flash-latest',
  }
  await updateFrom119({
    live_translation_settings: { geminiApiKey: 'e2e-key' },
    mixing_hearing,
  })
  expect(await settings()).toMatchObject({ allowed: true, provider: 'gemini' })
  await updateFrom119({ mixing_hearing })
  expect(await settings()).toMatchObject({ allowed: false })
})

test('from v0.1.119, a service with its key goes on hearing', async () => {
  await updateFrom119({
    mixing_hearing: {
      allowed: true,
      provider: 'openrouter',
      openrouterApiKey: 'sk-or-e2e',
    },
  })
  expect(await settings()).toMatchObject({
    allowed: true,
    provider: 'openrouter',
  })
})
