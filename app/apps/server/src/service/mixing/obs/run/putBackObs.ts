import { patchRun } from './syncState'
import type { ObsRequester } from '../obsRequester'
import { restoreScene } from '../sync/restoreScene'
import type { SyncRun } from '../types'

/** Puts OBS back as the test found it (program scene, mutes, no test scene), once. */
export async function putBackObs(
  obs: ObsRequester,
  run: SyncRun,
): Promise<void> {
  const { restore } = run
  if (!restore) return
  delete run.restore
  const problems = await restoreScene(obs, restore)
  patchRun(problems.length ? { restoreProblems: problems } : {})
}
