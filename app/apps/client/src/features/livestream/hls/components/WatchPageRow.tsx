import { getAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { LiveWatchPageRow } from './LiveWatchPageRow'
import { NextWatchPageRow } from './NextWatchPageRow'
import { useLiveUpload } from '../hooks/useLiveUpload'

/**
 * The livestream's own watch page: the running one's, or what is missing for
 * the next one to have it.
 */
export function WatchPageRow() {
  const upload = useLiveUpload()
  if (upload) return <LiveWatchPageRow status={upload} />
  // The demo has no hub to show its livestream on.
  return getAppRuntime() === 'demo' ? null : <NextWatchPageRow />
}
