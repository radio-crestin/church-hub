import { createStreamRelay } from './createStreamRelay'
import { shareMjpeg } from './mjpeg-stream'

export type { StreamSink } from './createStreamRelay'

/** The screen share's own relay. */
export const shareRelay = createStreamRelay(shareMjpeg)

export const {
  closeIngest,
  closeRelay,
  closeViewer,
  isIngestConnected,
  openIngest,
  openViewer,
  relayIngestMessage,
  remoteViewerCount,
  viewerMessage,
} = shareRelay
