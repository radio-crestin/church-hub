import { MixingInputError } from '../../console/mixingErrors'
import type { PageSource } from '../../pages'

interface SourceInput {
  title: string
  jsx?: string
  html?: string
  data?: unknown
  kit?: boolean
}

/** page_show's and page_render's fields as a page: jsx or html, one of them. */
export function toPageSource(input: SourceInput): PageSource {
  if ((input.jsx === undefined) === (input.html === undefined)) {
    throw new MixingInputError('Give jsx or html (one of them).')
  }
  return {
    title: input.title,
    kind: input.jsx === undefined ? 'html' : 'jsx',
    source: input.jsx ?? input.html ?? '',
    data: input.data ?? null,
    kit: input.kit ?? true,
  }
}
