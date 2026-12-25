import { type APIRequestContext, expect } from '@playwright/test'

import { rememberAppSettings } from './keep-app-settings'
import { SHOW_SUNG_MARKS_SETTING } from '../../../server/src/service/schedules/sungMarksSetting'

/**
 * Turns on the "sung / read" circles of a presentation's items, which are
 * hidden by default; the function it resolves to puts the setting back.
 */
export async function showSungMarks(
  request: APIRequestContext,
): Promise<() => Promise<void>> {
  const restore = await rememberAppSettings(request, [SHOW_SUNG_MARKS_SETTING])
  const saved = await request.post('/api/settings/app_settings', {
    data: { key: SHOW_SUNG_MARKS_SETTING, value: 'true' },
  })
  expect(saved.ok()).toBe(true)
  return restore
}
