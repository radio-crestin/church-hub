import { StreamSourceStatus } from './StreamSourceStatus'
import { StreamStartError } from './StreamStartError'
import { useStreaming } from '../../hooks'

/** The panel's last row: the stream's source, or why a start failed. */
export function SourceRow() {
  const { streamStartProgress } = useStreaming()
  return (
    <div className="relative h-14 @xl:h-12">
      {streamStartProgress?.step === 'error' ? (
        <StreamStartError progress={streamStartProgress} />
      ) : (
        <StreamSourceStatus />
      )}
    </div>
  )
}
