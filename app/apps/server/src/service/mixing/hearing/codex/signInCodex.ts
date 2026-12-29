import { type Codex, openCodex } from './openCodex'
import { MixingConflictError } from '../../console/mixingErrors'
import { emitMixingEvent } from '../../mixingEvents'

/** How long the sign-in page may stay open before it is given up (ms). */
const SIGN_IN_MS = 10 * 60_000

/** The Codex waiting for its sign-in page; one at a time, as each listens on the same port for the answer. */
let waiting: Codex | null = null

/**
 * Starts Codex's own "Sign in with ChatGPT" and returns its page's address, for a browser on this computer. Codex
 * keeps the sign-in itself; Church Hub never sees it. Settings › Mixing › Listening and analysis is told once it is done.
 */
export async function signInCodex(): Promise<{ url: string }> {
  waiting?.close()
  const codex = await openCodex(AbortSignal.timeout(SIGN_IN_MS))
  if (!codex) {
    throw new MixingConflictError("Codex isn't installed on this computer.")
  }
  waiting = codex
  codex.onEvent((method) => {
    if (method === 'closed') {
      if (waiting === codex) waiting = null
      emitMixingEvent({ type: 'analysis' })
    }
    if (method === 'account/login/completed') codex.close()
  })
  try {
    const { authUrl } = await codex.request<{ authUrl: string }>(
      'account/login/start',
      { type: 'chatgpt' },
    )
    return { url: authUrl }
  } catch (error) {
    codex.close()
    throw new MixingConflictError(
      `Codex couldn't start its sign-in: ${(error as Error).message}`,
    )
  }
}
