/**
 * `service/cloud-media/keepCloudMediaCopy.ts` in the browser build: the
 * browser keeps no gallery copies (the service worker caches what it
 * read), so the file passes on as it is.
 */
export function keepCloudMediaCopy(
  _id: string,
  _entry: unknown,
  body: ReadableStream<Uint8Array> | null,
): ReadableStream<Uint8Array> | null {
  return body
}
