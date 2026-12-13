import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * The desktop shell reads the "Share anonymous usage data" choice from
 * analytics.json next to the database (app/tauri/src/posthog/consent.rs),
 * not from the API: it reports a crash even when the server is down. So the
 * server keeps that file in step with the setting, the install id unchanged.
 */

interface ConsentFile {
  enabled: boolean
  installId: string
}

async function consentFilePath(request: APIRequestContext): Promise<string> {
  const response = await request.get('/api/database/info')
  expect(response.ok()).toBeTruthy()
  const { path } = (await response.json()).data as { path: string }
  return join(dirname(path), 'analytics.json')
}

const readConsentFile = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as ConsentFile

async function setUsageData(request: APIRequestContext, enabled: boolean) {
  const response = await request.put('/api/analytics', { data: { enabled } })
  expect(response.ok()).toBeTruthy()
}

test.describe('Usage-data choice on disk', () => {
  test.afterEach(async ({ request }) => {
    await setUsageData(request, true)
  })

  test('turning usage data off and on is written to analytics.json', async ({
    request,
  }) => {
    const path = await consentFilePath(request)
    await setUsageData(request, true)
    const { installId } = readConsentFile(path)
    expect(installId).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)

    await setUsageData(request, false)
    expect(readConsentFile(path)).toEqual({ enabled: false, installId })

    await setUsageData(request, true)
    expect(readConsentFile(path)).toEqual({ enabled: true, installId })
  })
})
