import { gunzipSync } from 'node:zlib'

interface ChurchRow<T> {
  version: number
  data: T
}
interface Head {
  snapshot: { key: string } | null
  segments: { key: string }[]
}

/** The row as the church's cloud has it now, for whoever reads it. */
export async function churchRow<T extends { uuid: string }>(
  readUrl: string,
  uuid: string,
): Promise<ChurchRow<T>> {
  async function readFile<File>(path: string): Promise<File> {
    const response = await fetch(`${readUrl}/${path}`)
    const bytes = Buffer.from(await response.arrayBuffer())
    return JSON.parse(
      (path.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8'),
    )
  }

  const { snapshot, segments } = await readFile<Head>('head.json')
  let found: ChurchRow<T> | undefined
  if (snapshot) {
    const { versions, ...library } = await readFile<{
      versions: Record<string, number>
    }>(snapshot.key)
    const data = (Object.values(library).filter(Array.isArray).flat() as T[])
      // A deletion has the row's uuid too.
      .find((row) => row.uuid === uuid && !('deletedAt' in row))
    const named = Object.keys(versions).find((key) => key.endsWith(`:${uuid}`))
    if (data && named) found = { version: versions[named] as number, data }
  }
  for (const { key } of segments) {
    const { changes } = await readFile<{
      changes: (ChurchRow<T> & { uuid: string })[]
    }>(key)
    found = changes.find((change) => change.uuid === uuid) ?? found
  }
  if (!found) throw new Error(`${uuid} is not in the church's data`)
  return found
}
