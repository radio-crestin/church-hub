import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { createUser, loginToken } from './helpers/mixing-user'
import { rawRequest } from './helpers/raw-request'

/**
 * An older Church Hub installed over data a newer one saved (CH-339, AI
 * Mixing's app_data_notice_dismiss): before its migrations touch the data
 * it keeps a copy next to app.db (`app-v<newer>-kept-<when>.db`), and
 * leaves a notice an administrator on this computer sees once, in the app
 * and in data_backup_list, until dismissed (the banner, DELETE
 * /api/database/notice or the app_data_notice_dismiss tool). The server
 * says which version it is through APP_VERSION, the variable the desktop
 * shell sets: the extra server starts as the newer version, then again on
 * the same data as the older one.
 */

const NEWER = '9.0.0'
const OLDER = '0.0.1'
const MARKER = 'e2e_saved_by_newer'

interface DataNotice {
  kind: string
  at: string
  fromVersion: string
  toVersion: string
  keptIn: string | null
}

const server = new ExtraServer(600)
let api: APIRequestContext

/** A tool's result through its REST twin, checking its status. */
async function tool<T>(
  request: APIRequestContext,
  name: string,
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: {} })
  const body = await res.text()
  expect(res.status(), `${name}: ${body}`).toBe(status)
  return JSON.parse(body).data as T
}

async function readNotice(): Promise<DataNotice | null> {
  const res = await api.get('/api/database/notice')
  expect(res.status()).toBe(200)
  return (await res.json()).data as DataNotice | null
}

test.describe
  .serial('an older version opening newer data keeps a copy and says so', () => {
    test.beforeAll(async () => {
      await server.start({ APP_VERSION: NEWER })
      api = await server.adminRequest()
      const saved = await api.post('/api/settings/app_settings', {
        data: { key: MARKER, value: 'yes' },
      })
      expect(saved.ok()).toBe(true)
      await api.dispose()
      await server.stop()

      await server.start({ APP_VERSION: OLDER })
      api = await server.adminRequest()
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
    })

    test('the copy of the newer data, the notice in the app and to agents, and dismissing it', async ({
      browser,
    }) => {
      let notice: DataNotice | null = null

      await test.step('the newer data is kept in a copy next to app.db, and the notice names it', async () => {
        notice = await readNotice()
        expect(notice).toMatchObject({
          kind: 'downgrade',
          fromVersion: NEWER,
          toVersion: OLDER,
          keptIn: expect.stringMatching(/^app-v9\.0\.0-kept-[\dTZ-]+\.db$/),
        })
        const copy = join(server.dataDir, notice?.keptIn as string)
        expect(existsSync(copy)).toBe(true)
        const db = new DatabaseSync(copy, { readOnly: true })
        try {
          const row = db
            .prepare('SELECT value FROM app_settings WHERE key = ?')
            .get(MARKER) as { value: string } | undefined
          expect(row?.value).toBe('yes')
        } finally {
          db.close()
        }
        const remembered = JSON.parse(
          readFileSync(join(server.dataDir, 'app-version.json'), 'utf8'),
        ) as { version: string }
        expect(remembered.version).toBe(OLDER)
      })

      await test.step('agents read it in data_backup_list', async () => {
        const listed = await tool<{ notice: DataNotice | null }>(
          api,
          'data_backup_list',
        )
        expect(listed.notice).toEqual(notice)
      })

      await test.step('only an administrator reads or dismisses it: not a person who mixes, not an agent', async () => {
        const userId = await createUser(api, [
          'mixing.view',
          'mixing.control',
          'settings.view',
        ])
        const { token: agentToken } = (
          await (await api.get('/api/mixing/agents/connection')).json()
        ).data as { token: string }
        const userCookie = {
          Cookie: `user_auth=${await loginToken(server.baseURL, userId)}`,
        }
        for (const auth of [
          userCookie,
          { Authorization: `Bearer ${agentToken}` },
        ]) {
          const refused = await rawRequest(
            server.baseURL,
            '/api/mixing/tools/app_data_notice_dismiss',
            {
              method: 'POST',
              headers: { ...auth, 'Content-Type': 'application/json' },
              body: '{}',
            },
          )
          expect(refused.status, JSON.stringify(Object.keys(auth))).toBe(403)
          expect(refused.body).toContain('Only an administrator')
        }
        for (const method of ['GET', 'DELETE']) {
          const refused = await rawRequest(
            server.baseURL,
            '/api/database/notice',
            { method, headers: userCookie },
          )
          expect(refused.status, method).toBe(403)
        }
        expect(await readNotice()).toEqual(notice)
        await api.delete(`/api/users/${userId}`)
      })

      const context = await browser.newContext({
        baseURL: server.baseURL,
        storageState: await api.storageState(),
      })
      const page = await context.newPage()
      await setAppLanguage(page, 'en')

      await test.step('the administrator sees what happened at startup, in plain words, and dismisses it', async () => {
        await page.goto('/')
        const banner = page.getByTestId('data-notice')
        await expect(banner).toBeVisible()
        await expect(banner).toContainText('Data from a newer Church Hub')
        await expect(banner).toContainText(
          `Church Hub ${OLDER} opened data saved by the newer ${NEWER}.`,
        )
        await expect(banner).toContainText(
          `A copy of that data is kept as ${notice?.keptIn} in the data folder.`,
        )
        await expect(banner).toContainText(
          `Install ${NEWER} or newer to get back what this version can’t show.`,
        )

        await banner.getByTestId('data-notice-dismiss').click()
        await expect(banner).toHaveCount(0)
        expect(await readNotice()).toBeNull()
        // Opened again, the app asks once and gets nothing to show.
        const asked = page.waitForResponse(
          (res) =>
            res.url().endsWith('/api/database/notice') &&
            res.request().method() === 'GET',
        )
        await page.reload()
        expect((await (await asked).json()).data).toBeNull()
        await expect(page.getByTestId('data-notice')).toHaveCount(0)
      })

      await test.step('an administrator can dismiss it with the tool too', async () => {
        // The notice as the server left it, put back in its file.
        writeFileSync(
          join(server.dataDir, 'data-notice.json'),
          JSON.stringify(notice),
        )
        expect(await readNotice()).toEqual(notice)
        const dismissed = await tool<{ dismissed: boolean }>(
          api,
          'app_data_notice_dismiss',
        )
        expect(dismissed).toEqual({ dismissed: true })
        expect(await readNotice()).toBeNull()
        expect(
          (await tool<{ notice: unknown }>(api, 'data_backup_list')).notice,
        ).toBeNull()
      })
      await context.close()
    })
  })
