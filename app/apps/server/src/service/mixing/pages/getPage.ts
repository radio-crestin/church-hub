import { readPage } from './readPages'
import type { Page } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The page, or an error that says where the ids are. */
export function getPage(id: string): Page {
  const page = readPage(id)
  if (!page)
    throw new MixingInputError(`No page "${id}": page_list lists them.`)
  return page
}
