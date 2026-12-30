import { randomBytes } from 'node:crypto'

import { portOwnedBy } from '../../../../utils/port/portOwnedBy'
import { MixingInputError } from '../../console/mixingErrors'
import { newPageId } from '../newPageId'
import { readPage } from '../readPages'
import type { Page, PageAuthor } from '../types'
import { upsertPage } from '../upsertPage'

export interface LocalPageStart {
  port: number
  pid: number
  /** The same page again (a script restarted): its link is kept. */
  id?: string
  /** A new page's title; an existing page's new one. */
  title?: string
  author: PageAuthor
}

/**
 * Registers a page a program on this computer serves on 127.0.0.1:<port>,
 * once that process is seen listening there; Church Hub itself is never one
 * (its own API would answer as to this computer). An existing page keeps its
 * source, shown again once the program stops, and its secret, so open links
 * still work after a restart.
 */
export async function startLocalPage(start: LocalPageStart): Promise<Page> {
  if (start.pid === process.pid) {
    throw new MixingInputError(
      'That is Church Hub itself: give the pid of the program serving the page.',
    )
  }
  if (!(await portOwnedBy(start.port, start.pid))) {
    throw new MixingInputError(
      `Process ${start.pid} is not listening on TCP port ${start.port} on this computer: start the server first, then give its own pid and port.`,
    )
  }
  const before = start.id === undefined ? null : readPage(start.id)
  const title = start.title ?? before?.title
  if (!title) {
    throw new MixingInputError(
      `No page "${start.id}" yet: give a title to make it.`,
    )
  }
  const now = Date.now()
  return upsertPage({
    id: start.id ?? newPageId(title),
    title,
    kind: before?.kind ?? 'html',
    source: before?.source ?? '',
    data: before?.data ?? null,
    kit: before?.kit ?? true,
    version: (before?.version ?? 0) + 1,
    errors: [],
    live: {
      sources: [],
      startedAt: now,
      server: {
        port: start.port,
        pid: start.pid,
        secret: before?.live?.server?.secret ?? randomBytes(24).toString('hex'),
      },
    },
    author: before?.author ?? start.author,
    shownAt: now,
    createdAt: before?.createdAt ?? now,
    updatedAt: now,
  })
}
