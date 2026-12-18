import type { z } from 'zod'

import type { MixingTool } from './types'

/** A mixing tool, typed from its input schema. */
export function defineTool<I extends z.ZodType, O>(
  tool: MixingTool<I, O>,
): MixingTool<I, O> {
  return tool
}
