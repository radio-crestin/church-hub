import { fileURLToPath } from 'node:url'

import { spawnTracked } from './spawn-tracked'
import { FAKE_AUDIO_PORT } from '../../playwright.config'

const SCRIPT = fileURLToPath(new URL('./fake-audio-server.ts', import.meta.url))

/**
 * Starts the stand-in audio server where the test server looks for one (or
 * on `port`, for an extra server), so a click on a track really starts it.
 * With `systemVolume`, the computer has a volume to follow, as on Windows.
 * Returns the function that stops it.
 */
export async function startFakeAudioServer(
  port = FAKE_AUDIO_PORT,
  { systemVolume = false }: { systemVolume?: boolean } = {},
): Promise<() => void> {
  const child = spawnTracked(
    process.platform === 'win32' ? 'bun.exe' : 'bun',
    [SCRIPT, String(port), ...(systemVolume ? ['--system-volume'] : [])],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  await new Promise<void>((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`fake audio server did not start: ${output}`))
    }, 15_000)
    const onData = (chunk: Buffer) => {
      output += chunk.toString()
      if (output.includes('[fake-audio] listening')) {
        clearTimeout(timer)
        resolve()
      }
    }
    child.stdout?.on('data', onData)
    child.stderr?.on('data', onData)
    child.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`fake audio server exited (${code}): ${output}`))
    })
  })
  return () => child.kill()
}
