import { eq } from 'drizzle-orm'

import { getPage } from './getPage'
import { getDatabase } from '../../../db'
import { mixingPages } from '../../../db/schema/mixing-pages'
import { emitMixingEvent } from '../mixingEvents'

/** Removes the page (an error when there is none), and tells the app. */
export function deletePage(id: string): void {
  getPage(id)
  getDatabase().delete(mixingPages).where(eq(mixingPages.id, id)).run()
  emitMixingEvent({ type: 'pages', targets: [id] })
}
