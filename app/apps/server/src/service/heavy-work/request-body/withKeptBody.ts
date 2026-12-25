import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { KeptBody } from './types'
import { writeStream } from '../../../utils/writeStream'

/**
 * Runs `use` with the request's body in a file, for a heavy job to read
 * (readKeptJson): a big import never passes through the server's memory.
 */
export async function withKeptBody<T>(
  req: Request,
  use: (body: KeptBody) => Promise<T>,
): Promise<T> {
  const path = join(tmpdir(), `church-hub-import-${randomUUID()}.json`)
  try {
    await writeStream(path, req.body)
    return await use({ path })
  } finally {
    await rm(path, { force: true })
  }
}
