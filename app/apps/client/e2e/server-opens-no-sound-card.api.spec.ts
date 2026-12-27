import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

import { serverPid } from './helpers/server-pid'

/**
 * The server lists the sound cards in the audio process, never in its own:
 * on Linux that opened ALSA's default device, PipeWire's plug-in, whose
 * pw_thread_loop_stop() sometimes never returns, and the server froze for
 * good (T-351).
 */
test('listing the sound cards opens none in the server', async ({
  request,
}) => {
  test.skip(process.platform !== 'linux', 'ALSA is Linux only')

  const res = await request.get('/api/live-translation/devices')
  expect(res.status()).toBe(200)

  const loaded = readFileSync(`/proc/${serverPid()}/maps`, 'utf8')
  // MIDI loads ALSA's own library (libasound), which opens no card by itself.
  expect(loaded).not.toMatch(/librtaudio|pipewire/)
})
