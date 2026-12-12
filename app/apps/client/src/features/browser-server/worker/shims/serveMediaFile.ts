import { fetchShippedFile } from './fetchShippedFile'

/**
 * `service/background-media/serveMediaFile.ts` in the browser build: the
 * only gallery files the web app holds are the built-in ones it ships
 * (localBackgroundMedia.ts), whose "path" is their URL on its own origin.
 */
export async function serveMediaFile(
  url: string,
  _mimeType: string,
  rangeHeader: string | null,
  headOnly: boolean,
): Promise<Response> {
  return fetchShippedFile(url, rangeHeader, headOnly)
}
