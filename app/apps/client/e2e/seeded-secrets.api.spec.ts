import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { redactSecrets } from '../../server/src/db/fixtures/redact-secrets'
import { SECRET_VALUE } from '../../server/src/db/fixtures/secret-patterns'

// Compiled into the app and seeded into every install: a secret in one ships to every user.
const FIXTURES_DIR = fileURLToPath(
  new URL('../../server/src/db/fixtures', import.meta.url),
)

/**
 * A fresh install must not start with a secret from the repo:
 * no AI provider key, and its own listener link (a hosted room whose host
 * key it made itself).
 */

test.describe('Seeded secrets', () => {
  test("no seed or shipped fixture holds a secret; the stream secret is this install's", async ({
    request,
  }) => {
    await test.step('the stream secret is made by this install', async () => {
      const response = await request.get('/api/live-translation/stream-secret')
      expect(response.status()).toBe(200)

      const { secret } = await response.json()
      expect(secret).toMatch(/^h1[A-Za-z0-9_-]{43}$/)
    })
    await test.step('no seeded setting holds an API key', async () => {
      const response = await request.get('/api/settings/app_settings')
      expect(response.status()).toBe(200)

      const { data } = await response.json()
      const settings = data as { key: string; value: string }[]
      const aiConfigs = settings.filter((s) =>
        s.key.endsWith('ai_search_config'),
      )

      expect(aiConfigs.length).toBeGreaterThan(0)
      for (const { key, value } of aiConfigs) {
        expect({ key, apiKey: JSON.parse(value).apiKey ?? null }).toEqual({
          key,
          apiKey: null,
        })
      }
    })
    await test.step('no seeded setting holds a key-shaped value or a secret-named field', async () => {
      const response = await request.get('/api/settings/app_settings')
      const { data } = await response.json()
      for (const { key, value } of data as { key: string; value: string }[]) {
        expect({ key, keyShaped: SECRET_VALUE.test(value) }).toEqual({
          key,
          keyShaped: false,
        })
        let parsed: unknown = value
        try {
          parsed = JSON.parse(value)
        } catch {
          // A plain string setting: the key-shape check above covers it.
        }
        expect({ key, value: redactSecrets(parsed) }).toEqual({
          key,
          value: parsed,
        })
      }
    })
    await test.step('the shipped fixtures hold no secret', async () => {
      const files = readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json'))
      expect(files.length).toBeGreaterThan(0)
      for (const file of files) {
        const text = readFileSync(join(FIXTURES_DIR, file), 'utf8')
        expect({
          file,
          key: text.match(SECRET_VALUE)?.[0].slice(0, 6) ?? null,
        }).toEqual({
          file,
          key: null,
        })
        const fixture = JSON.parse(text)
        expect(redactSecrets(fixture), file).toEqual(fixture)
      }
    })
  })
})
