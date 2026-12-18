import { updateSignalSession } from './updateSignalSession'
import { waitForPhone } from './waitForPhone'

/**
 * Puts a one-button prompt on the page and waits for its tap; returns the
 * tap's own time, which a timed test cuts its window from, so no agent turn
 * sits between the tap and the recording.
 */
export async function promptAndWait(
  id: string,
  step: number,
  prompt: {
    text: string
    button: string
    countdownS?: number
    seconds?: number
  },
  options: { timeoutMs: number; signal?: AbortSignal },
): Promise<
  | { kind: 'tapped'; atMs: number }
  | { kind: 'skipped' }
  | { kind: 'timeout' }
  | { kind: 'aborted' }
> {
  const since = Date.now()
  const session = updateSignalSession(id, { step, prompt })
  const promptId = session.prompt?.id
  const waited = await waitForPhone(id, step, ['tapped', 'skipped'], {
    ...options,
    sinceMs: since,
    promptId,
  })
  if (waited.kind === 'acted' && waited.phone.state === 'tapped')
    return { kind: 'tapped', atMs: waited.phone.atMs }
  updateSignalSession(id, { prompt: null })
  return waited.kind === 'acted' ? { kind: 'skipped' } : waited
}
