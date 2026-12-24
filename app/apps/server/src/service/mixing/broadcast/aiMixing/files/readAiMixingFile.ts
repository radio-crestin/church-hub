import { readFileSync } from 'node:fs'
import type { z } from 'zod'

/** One of AI Mixing's files, only read. What isn't as AI Mixing writes it throws, naming the value. */
export function readAiMixingFile<S extends z.ZodType>(
  path: string,
  schema: S,
): z.infer<S> {
  const result = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
  if (result.success) return result.data
  const [issue] = result.error.issues
  throw new Error(
    `"${path}" has a value AI Mixing doesn't write (${issue?.path.join('.')}: ${issue?.message})`,
  )
}
