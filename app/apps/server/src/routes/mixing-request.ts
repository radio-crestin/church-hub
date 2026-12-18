import { MixingInputError, MixingTooLargeError } from '../service/mixing'
import {
  MAX_SCENE_FILE_BYTES,
  MAX_SCENE_NAME,
} from '../service/mixing/scenes/types'

/** Room for the JSON around an imported file's text (its quotes and escapes). */
const IMPORT_BODY_MARGIN = 256 * 1024

/** A request's JSON body; `{}` when empty. With `maxBytes`, a bigger body is refused (413) before it is parsed. */
export async function readBody(
  req: Request,
  maxBytes?: number,
): Promise<Record<string, unknown>> {
  if (maxBytes !== undefined) {
    const declared = Number(req.headers.get('content-length') ?? 0)
    if (declared > maxBytes) throw tooLarge()
  }
  const text = await req.text()
  if (maxBytes !== undefined && Buffer.byteLength(text) > maxBytes) {
    throw tooLarge()
  }
  if (!text) return {}
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new MixingInputError('The body must be JSON')
  }
}

const tooLarge = () => new MixingTooLargeError('A scene file is at most 1 MB')

/** The most an import's body may be: a 1 MB file and its JSON. */
export const IMPORT_BODY_BYTES = MAX_SCENE_FILE_BYTES + IMPORT_BODY_MARGIN

/** A `name` given in the body, at most 120 characters; undefined when left out. */
export function optionalName(
  body: Record<string, unknown>,
): string | undefined {
  const { name } = body
  if (name === undefined) return undefined
  if (typeof name !== 'string' || name.length > MAX_SCENE_NAME) {
    throw new MixingInputError(
      `\`name\` is text, at most ${MAX_SCENE_NAME} characters`,
    )
  }
  return name
}

/** A time in ms given as `name`; undefined when left out. */
export function timeOf(value: unknown, name: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value === 'number' && Number.isFinite(value)) return value
  throw new MixingInputError(`\`${name}\` is a time in ms`)
}
