import { SYNC_SCENE } from './syncScene'
import type { ObsRequester } from '../obsRequester'
import type { SceneRestore } from '../types'

/** Puts the program scene and the mutes back and removes the test scene; tries every step, returns what failed. */
export async function restoreScene(
  obs: ObsRequester,
  restore: SceneRestore,
): Promise<string[]> {
  const problems: string[] = []
  const attempt = async (what: string, step: () => Promise<unknown>) => {
    try {
      await step()
    } catch (error) {
      problems.push(
        `${what}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
  await attempt(`switch back to "${restore.programScene}"`, () =>
    obs.request('SetCurrentProgramScene', { sceneName: restore.programScene }),
  )
  for (const inputName of restore.muted) {
    await attempt(`unmute "${inputName}"`, () =>
      obs.request('SetInputMute', { inputName, inputMuted: false }),
    )
  }
  for (const inputName of restore.unmuted) {
    await attempt(`mute "${inputName}" again`, () =>
      obs.request('SetInputMute', { inputName, inputMuted: true }),
    )
  }
  await attempt('remove the test scene', () =>
    obs.request('RemoveScene', { sceneName: SYNC_SCENE }),
  )
  return problems
}
