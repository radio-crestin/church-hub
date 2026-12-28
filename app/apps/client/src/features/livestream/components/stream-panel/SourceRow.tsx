import { SOURCE_ROW } from './rowHeights'
import { StreamSourceStatus } from './StreamSourceStatus'
import { StreamStartError } from './StreamStartError'
import { useStreaming } from '../../hooks'

/** The panel's last row: the stream's source, or why a start failed. */
export function SourceRow() {
  const { streamStartProgress } = useStreaming()
  return (
    <div className={`relative ${SOURCE_ROW}`}>
      {streamStartProgress?.step === 'error' ? (
        <StreamStartError progress={streamStartProgress} />
      ) : (
        <StreamSourceStatus />
      )}
    </div>
  )
}
