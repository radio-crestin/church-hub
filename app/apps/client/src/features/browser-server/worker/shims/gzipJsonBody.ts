import { gzipJsonStream } from '../../../../../../server/src/service/sync/cloud/gzipJsonStream'

/**
 * `service/sync/cloud/gzipJsonBody.ts` in the browser build: a browser
 * doesn't upload a stream (Chrome only with `duplex: 'half'` over HTTP/2,
 * Safari and Firefox not at all; the fetch throws before it is sent), so
 * the body is gzipped whole first, then sent as bytes.
 */
export async function gzipJsonBody(value: unknown): Promise<Blob> {
  return new Response(gzipJsonStream(value)).blob()
}

export const jsonBody = (value: unknown): string => JSON.stringify(value)
