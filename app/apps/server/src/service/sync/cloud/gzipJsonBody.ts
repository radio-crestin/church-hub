import { gzipJsonStream } from './gzipJsonStream'

/**
 * `value` as a gzipped JSON request body. Bun uploads a stream, so it goes
 * out as it is made (gzipJsonStream). The browser build swaps this file
 * (worker/shims/gzipJsonBody.ts): a browser can't upload a stream.
 */
export async function gzipJsonBody(value: unknown): Promise<BodyInit> {
  return gzipJsonStream(value)
}
