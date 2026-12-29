import type { CallToolResult } from '@modelcontextprotocol/server'

import { runInSession } from './callingSession'
import { requireAllowedInSession } from './requireAllowedInSession'
import { toolResult } from './toolResult'
import type { MixingTool, ToolCaller } from './types'
import { AudioProcessError } from '../audio/audioProcessError'
import {
  MixingConflictError,
  MixingInputError,
  MixingNotConnectedError,
  MixingNotFoundError,
  MixingPermissionError,
  MixingTooLargeError,
} from '../console/mixingErrors'
import { mixingLogger } from '../logger'
import { memoryNotices } from '../memory/memoryNotices'

/**
 * Runs a tool for an agent: its result, plus the notices it should see (a
 * person changed a memory it read). A refused or failed call is an error
 * result the agent reads, never a dropped connection.
 */
export async function callTool(
  tool: MixingTool,
  input: unknown,
  caller: ToolCaller,
): Promise<CallToolResult> {
  try {
    requireAllowedInSession(tool, caller)
    const output = await runInSession(caller, () => tool.run(input, caller))
    return toolResult(output, memoryNotices(caller))
  } catch (error) {
    const expected =
      error instanceof MixingInputError ||
      error instanceof MixingConflictError ||
      error instanceof MixingPermissionError ||
      error instanceof MixingNotConnectedError ||
      error instanceof MixingNotFoundError ||
      error instanceof MixingTooLargeError ||
      (error instanceof AudioProcessError && error.code === 'unavailable')
    if (!expected) {
      mixingLogger.error('A mixing tool failed', {
        tool: tool.name,
        agent: caller.agent,
        error: String(error),
      })
    }
    const message = error instanceof Error ? error.message : String(error)
    return { isError: true, content: [{ type: 'text', text: message }] }
  }
}
