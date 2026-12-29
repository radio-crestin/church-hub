import type { SinkOptions } from './createStreamRelay'

/** What a page behind the encrypted link draws: all of it comes in its one stream. */
export type InBandViewer = Pick<
  SinkOptions,
  'h264' | 'jpegInBand' | 'asksForJpeg'
>

/**
 * A page behind the encrypted link says so in its stream's address
 * (`?jpeg=1`, and `&h264=1` when it decodes that): an <img> of the MJPEG
 * stream would go outside the link. Undefined for any other viewer.
 */
export function inBandViewer(url: URL): InBandViewer | undefined {
  if (url.searchParams.get('jpeg') !== '1') return undefined
  return {
    h264: url.searchParams.get('h264') === '1',
    jpegInBand: true,
    asksForJpeg: true,
  }
}
