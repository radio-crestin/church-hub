import { gzipJsonStream } from './gzipJsonStream'

/** A JSON body a heavy job wrote and compressed already. */
export interface GzippedJson {
  gzippedJson: Uint8Array<ArrayBuffer>
}

const isGzipped = (value: unknown): value is GzippedJson =>
  value !== null && typeof value === 'object' && 'gzippedJson' in value

/**
 * `value` as a gzipped JSON request body. Bun uploads a stream, so it goes
 * out as it is made (gzipJsonStream). The browser build swaps this file
 * (worker/shims/gzipJsonBody.ts): a browser can't upload a stream.
 */
export async function gzipJsonBody(value: unknown): Promise<BodyInit> {
  return isGzipped(value) ? value.gzippedJson : gzipJsonStream(value)
}

/** `value` as a plain JSON request body, for a service that doesn't take gzip. */
export function jsonBody(value: unknown): string {
  return isGzipped(value)
    ? new TextDecoder().decode(Bun.gunzipSync(value.gzippedJson))
    : JSON.stringify(value)
}
