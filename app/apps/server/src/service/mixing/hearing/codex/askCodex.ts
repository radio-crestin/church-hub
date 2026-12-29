import { dirname } from 'node:path'

import { codexEarProblem } from './codexEarProblem'
import { type Codex, openCodex } from './openCodex'
import { readCodexEar } from './readCodexEar'
import { MixingConflictError } from '../../console/mixingErrors'
import { HEARING_ROLE } from '../hearingRole'
import type { HearingSettings } from '../types'

/** The longest a clip may take to be heard (ms). */
const ANSWER_MS = 120_000

/** The other MCP servers in the person's Codex, each switched off for this thread: Church Hub's own tools too. */
async function withoutTools(codex: Codex) {
  const { config } = await codex.request<{
    config: { mcp_servers?: Record<string, unknown> | null }
  }>('config/read')
  return {
    mcp_servers: Object.fromEntries(
      Object.keys(config.mcp_servers ?? {}).map((name) => [
        name,
        { enabled: false },
      ]),
    ),
    features: { shell_tool: false, apps: false, plugins: false },
    web_search: 'disabled',
  }
}

/** The turn's answer once it is over; what went wrong otherwise. */
function answerOf(codex: Codex): Promise<string> {
  return new Promise((resolve, reject) => {
    let said = ''
    codex.onEvent((method, params) => {
      if (method === 'item/completed') {
        const item = params.item as { type?: string; text?: string }
        if (item.type === 'agentMessage') said = item.text ?? ''
      }
      if (method === 'closed')
        reject(new Error('Codex ended before it answered'))
      if (method !== 'turn/completed') return
      const turn = params.turn as {
        status: string
        error?: { message?: string } | null
      }
      if (turn.status === 'completed' && said.trim()) resolve(said.trim())
      else reject(new Error(turn.error?.message ?? `the turn ${turn.status}`))
    })
  })
}

/**
 * What Codex says it hears in the clip, asked the question, with the ChatGPT account signed in there. A thread of its
 * own that is kept nowhere and can only listen: no files, commands, web or other tools, whatever is said in the clip.
 * `onSend` runs right before the clip leaves.
 */
export async function askCodex(
  settings: HearingSettings,
  clipPath: string,
  about: string,
  question: string,
  onSend: (model: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const limit = AbortSignal.timeout(ANSWER_MS)
  const codex = await openCodex(
    signal ? AbortSignal.any([signal, limit]) : limit,
  )
  try {
    const ear = await readCodexEar(codex, settings)
    if (!codex || ear.state !== 'ready') {
      throw new MixingConflictError(
        codexEarProblem(ear.state === 'ready' ? 'notInstalled' : ear.state),
      )
    }
    const { thread } = await codex.request<{ thread: { id: string } }>(
      'thread/start',
      {
        model: ear.model,
        modelProvider: 'openai',
        cwd: dirname(clipPath),
        ephemeral: true,
        environments: [],
        sandbox: 'read-only',
        approvalPolicy: 'never',
        developerInstructions: HEARING_ROLE,
        config: await withoutTools(codex),
      },
    )
    const answer = answerOf(codex)
    // Its failure is the caller's; a turn/start refused first must not leave it unhandled.
    answer.catch(() => {})
    onSend(ear.model)
    await codex.request('turn/start', {
      threadId: thread.id,
      input: [
        { type: 'text', text: `${about}\n\n${question}`, text_elements: [] },
        { type: 'localAudio', path: clipPath },
      ],
    })
    return await answer
  } catch (error) {
    if (error instanceof MixingConflictError) throw error
    throw new MixingConflictError(
      `Codex didn't hear the clip: ${limit.aborted ? 'it took too long' : (error as Error).message}. Measure instead (audio_analyze, audio_spectrogram).`,
    )
  } finally {
    codex?.close()
  }
}
