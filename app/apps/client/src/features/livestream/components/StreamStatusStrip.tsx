import { StreamSourceStatus } from './StreamSourceStatus'
import { StreamStartError } from './StreamStartError'
import { useStreaming } from '../hooks'

/**
 * The line under the livestream's button and its YouTube section: the stream's
 * source, or why a start failed. Its place is always there, as tall as what it
 * usually says.
 */
export function StreamStatusStrip() {
  const { streamStartProgress } = useStreaming()
  return (
    <div className="relative h-28 shrink-0 sm:h-16">
      {streamStartProgress?.step === 'error' ? (
        <StreamStartError progress={streamStartProgress} />
      ) : (
        <StreamSourceStatus />
      )}
    </div>
  )
}
