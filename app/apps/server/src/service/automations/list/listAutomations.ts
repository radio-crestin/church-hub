import { mayChange, maySee } from './mayUse'
import type { AutomationItem } from './types'
import type { Access } from '../access'
import { readPausedTypes } from '../gate/pausedTypes'
import { automationsLogger } from '../logger'
import { PROVIDERS } from '../providers'
import { lastRuns } from '../runs/lastRuns'

/** Every automation this person may see. A kind that can't be read is left out, and logged: the others still show. */
export async function listAutomations(
  access: Access,
): Promise<AutomationItem[]> {
  const runs = lastRuns()
  const pausedTypes = readPausedTypes()
  const lists = await Promise.all(
    PROVIDERS.filter((provider) => maySee(provider, access)).map(
      async (provider) => {
        try {
          const canChange = mayChange(provider, access)
          const paused =
            !provider.keepsRunning && pausedTypes.includes(provider.type)
          return (await provider.list()).map((draft) => ({
            ...draft,
            type: provider.type,
            canChange,
            paused,
            lastRunAt: runs.get(draft.key) ?? null,
          }))
        } catch (error) {
          automationsLogger.error(`Listing ${provider.kind} failed: ${error}`)
          return []
        }
      },
    ),
  )
  return lists.flat()
}
