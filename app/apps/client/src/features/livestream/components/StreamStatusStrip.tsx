import { StreamSourceStatus } from './StreamSourceStatus'
import { StreamStartError } from './StreamStartError'
import { useStreaming } from '../hooks'

/** One place for the livestream's source, and for a start that failed. */
export function StreamStatusStrip() {
  const { streamStartProgress } = useStreaming()
  return streamStartProgress?.step === 'error' ? (
    <StreamStartError progress={streamStartProgress} />
  ) : (
    <StreamSourceStatus />
  )
}
