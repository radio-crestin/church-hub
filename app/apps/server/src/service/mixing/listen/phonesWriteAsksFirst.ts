import { agentAsksFirst } from './agentAsksFirst'
import type { TrackedApply } from '../changes/types'

/** What the headphones play: a solo switch, every solo cleared, the solo bus's own settings. */
const ON_THE_PHONES = /^\/?(-stat\/solosw|-action\/clearsolo|config\/solo)\b/i

/**
 * Refuses an agent's writes to the solos while someone needs the headphones (agentAsksFirst), whatever it writes
 * them with: a set, an undo, a restore. Not what a person approved (a proposal), nor what was confirmed: a listen's
 * own writes are, having asked already.
 */
export async function phonesWriteAsksFirst(input: TrackedApply): Promise<void> {
  const agent = input.agent ?? (input.source === 'ai' ? 'agent' : null)
  if (input.approved || input.confirmSoloLoop) return
  if (!input.changes.some(({ param }) => ON_THE_PHONES.test(param))) return
  await agentAsksFirst(
    { userId: input.userId ?? null, agent },
    false,
    'confirm: true (osc_set_parameter, osc_undo_change), or they do it in the app',
  )
}
