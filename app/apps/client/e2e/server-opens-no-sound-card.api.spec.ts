import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

import { serverPid } from './helpers/server-pid'

/**
 * Run from source, the server lists sound cards on its main thread (audify),
 * and every page load asks for the list. On Linux that opened ALSA's default
 * device, PipeWire's plug-in, whose pw_thread_loop_stop() sometimes never
 * returns: the test server froze for the rest of the run (T-351). Test
 * servers have an ALSA configuration with no devices, so it is never loaded.
 */
test('listing the sound cards never loads PipeWire into the test server', async ({
  request,
}) => {
  test.skip(process.platform !== 'linux', 'ALSA is Linux only')

  const res = await request.get('/api/live-translation/devices')
  expect(res.status()).toBe(200)

  const loaded = readFileSync(`/proc/${serverPid()}/maps`, 'utf8')
  expect(loaded).toContain('librtaudio')
  expect(loaded).not.toContain('pipewire')
})
