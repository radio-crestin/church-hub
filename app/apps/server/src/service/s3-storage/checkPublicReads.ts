import { listsFilesAbove } from './listsFilesAbove'

/**
 * How a page of another site reads the bucket's public address:
 * - `ready`: it can, and only what it has the address of
 * - `wrong_address`: the files open, but at another address
 * - `not_public`: the address answers no file to anyone
 * - `no_cors`: a browser refuses the answer to that site's pages
 * - `lists_files`: anyone can list the bucket, so one video leads to all
 */
export type PublicReads =
  | 'ready'
  | 'wrong_address'
  | 'not_public'
  | 'no_cors'
  | 'lists_files'

/** A file just written: its public URL and what it holds. */
export interface WrittenFile {
  url: string
  text: string
}

const TIMEOUT_MS = 10_000

/**
 * The answer that opens `file` to anyone; null when there is none, or it is
 * something else (a website that answers every address with its own page).
 */
export async function openPublicly(
  { url, text }: WrittenFile,
  origin: string,
): Promise<Response | null> {
  try {
    const answer = await fetch(url, {
      headers: { Origin: origin },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return answer.ok && (await answer.text()) === text ? answer : null
  } catch {
    return null
  }
}

/** Reads `file` as a page of `origin` would. */
export async function checkPublicReads(
  file: WrittenFile,
  origin: string,
): Promise<Exclude<PublicReads, 'wrong_address'>> {
  const answer = await openPublicly(file, origin)
  if (!answer) return 'not_public'
  const allowed = answer.headers.get('Access-Control-Allow-Origin')
  if (allowed !== '*' && allowed !== origin) return 'no_cors'
  return (await listsFilesAbove(file.url)) ? 'lists_files' : 'ready'
}
