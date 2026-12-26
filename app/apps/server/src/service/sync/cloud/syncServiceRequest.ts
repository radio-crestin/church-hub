import type { CloudIdentity } from './cloudIdentityStore'
import { getInstallation } from './getInstallation'
import { gzipJsonBody, jsonBody } from './gzipJsonBody'
import { oneWriteAtATime } from './oneWriteAtATime'
import { setServerConflict } from './serverConflict'
import { noteServiceEntityTypes } from './serviceEntityTypes'
import { reportTokenRefused } from './tokenRefused'

/**
 * Requests to the sync service give up after this long: a read is small and
 * answered at once, a write may carry a library shard up a slow line.
 */
const READ_TIMEOUT_MS = 15_000
const WRITE_TIMEOUT_MS = 60_000

/**
 * Services that take gzipped request bodies: each says so on its answers
 * (`Accept-Encoding: gzip`, RFC 7694); one that never has (an older
 * service) gets them plain.
 */
const gzipServices = new Set<string>()

/** The sync service's answer: its HTTP status and JSON body. */
export interface SyncServiceResponse<T> {
  status: number
  body: T & { error?: string; code?: string }
}

interface ServerInUseBody {
  code?: string
  otherPc?: { name?: string | null; lastSeenAt?: number | null }
}

export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

type SendForChurch = (
  method: Method,
  path: string,
  body?: unknown,
) => Promise<SyncServiceResponse<unknown>>

let sendElsewhere: SendForChurch | null = null

/**
 * In a helper process (a large round): its requests about the church go
 * through the server, which alone keeps their turn, what the service takes
 * and whether another PC holds the church.
 */
export function sendThroughServer(send: SendForChurch): void {
  sendElsewhere = send
}

/**
 * Calls the sync service (churchhub-backend's /sync routes). With an
 * identity, `path` is under the church (or, `atRoot`, under /sync, as the
 * shared libraries are) and the server token authenticates;
 * `ownerTicket` signs in as the church's owner instead. Every call names
 * this installation (a PC's; a browser has none), so the service can tell a
 * second PC holding the same token (a restored backup) from this one: its
 * 409 server_in_use is kept (getServerConflict) and thrown as
 * `server_in_use`. Writes go one at a time (oneWriteAtATime).
 */
export async function syncServiceRequest<T>(
  target: {
    serviceUrl: string
    identity?: CloudIdentity
    ownerTicket?: string
    atRoot?: boolean
  },
  method: Method,
  path: string,
  body?: unknown,
): Promise<SyncServiceResponse<T>> {
  if (sendElsewhere) {
    return (await sendElsewhere(method, path, body)) as SyncServiceResponse<T>
  }
  const { serviceUrl, identity, ownerTicket, atRoot } = target
  const base = serviceUrl.replace(/\/+$/, '')
  const url =
    identity && !atRoot
      ? `${base}/sync/churches/${encodeURIComponent(identity.churchId)}${path}`
      : `${base}/sync${path}`
  const token = identity?.serverToken ?? ownerTicket
  const installation = getInstallation()
  // A gzipped file (a library shard) goes as it is; anything else as JSON,
  // gzipped when the service takes it.
  const binary = body instanceof Uint8Array
  const send = async (gzip: boolean) =>
    fetch(url, {
      method,
      headers: {
        'Content-Type': binary ? 'application/gzip' : 'application/json',
        ...(gzip && { 'Content-Encoding': 'gzip' }),
        ...(installation && {
          'X-Church-Hub-Installation': installation.id,
          'X-Church-Hub-Installation-Name': encodeURIComponent(
            installation.name,
          ),
        }),
        // The shared libraries' routes aren't under the church: name it.
        ...(identity && atRoot && { 'X-Church-Hub-Church': identity.churchId }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: binary
        ? (body as BodyInit)
        : body === undefined
          ? undefined
          : gzip
            ? await gzipJsonBody(body)
            : jsonBody(body),
      signal: AbortSignal.timeout(
        method === 'GET' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS,
      ),
    })
  const gzip = !binary && body !== undefined && gzipServices.has(base)
  const request = (compressed: boolean) =>
    method === 'GET'
      ? send(compressed)
      : oneWriteAtATime(() => send(compressed))
  let response = await request(gzip)
  if (gzip && response.status === 415) {
    // The service behind this address changed: send it plain from now on.
    gzipServices.delete(base)
    await response.body?.cancel()
    response = await request(false)
  }
  if (/\bgzip\b/i.test(response.headers.get('Accept-Encoding') ?? '')) {
    gzipServices.add(base)
  }
  noteServiceEntityTypes(base, response.headers.get('X-Sync-Entity-Types'))
  const json = (await response.json().catch(() => ({}))) as T & {
    error?: string
    code?: string
  }
  if (identity && response.status === 409 && json.code === 'server_in_use') {
    const { otherPc } = json as ServerInUseBody
    setServerConflict({
      otherPcName: otherPc?.name ?? null,
      otherPcLastSeenAt: otherPc?.lastSeenAt ?? null,
    })
    throw new Error('server_in_use')
  }
  if (identity && response.ok) setServerConflict(null)
  if (identity && response.status === 401) reportTokenRefused()
  return { status: response.status, body: json }
}

/** The service's refusal as an error message: `<code>: <error>`. */
export function serviceError(response: SyncServiceResponse<unknown>): Error {
  const { code, error } = response.body
  return new Error(
    `Sync service ${response.status}${code ? ` ${code}` : ''}: ${error ?? 'request failed'}`,
  )
}
