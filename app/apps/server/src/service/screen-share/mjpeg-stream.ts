import { createMjpegStream } from './createMjpegStream'

/** The screen share's own MJPEG stream. */
export const shareMjpeg = createMjpegStream()
export const { closeMjpegStreams, openMjpegStream, publishFrame } = shareMjpeg
