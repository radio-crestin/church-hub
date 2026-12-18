import { announceProgramScene } from './announceProgramScene'
import { discardRecording } from './discardRecording'
import { whilePuttingBack } from './isSyncTestRunning'
import { patchRun } from './syncState'
import type { ObsRequester } from '../obsRequester'
import { restoreScene } from '../sync/restoreScene'
import type { SyncRun } from '../types'

/**
 * Puts OBS back as the test found it (no recording of its own, program
 * scene, mutes, no test scene), once; if OBS fails on the way, the run keeps
 * what to put back for later. OBS stays held until it is back.
 */
export async function putBackObs(
  obs: ObsRequester,
  run: SyncRun,
): Promise<void> {
  const { restore } = run
  if (!restore) return
  delete run.restore
  try {
    await whilePuttingBack(async () => {
      if (restore.recording) await discardRecording(obs)
      const problems = await restoreScene(obs, restore)
      patchRun(problems.length ? { restoreProblems: problems } : {})
    })
  } catch (error) {
    run.restore = restore
    patchRun({})
    throw error
  }
  await announceProgramScene()
}
