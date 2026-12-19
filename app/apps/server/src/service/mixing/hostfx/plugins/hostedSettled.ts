import type { HostedStatus } from './types'

/** Whether an installed plug-in has settled: running, or given up (failed, crashed for good). */
export function hostedSettled(hosted: HostedStatus | undefined): boolean {
  return (
    hosted !== undefined &&
    hosted.state !== 'starting' &&
    !(hosted.state === 'crashed' && hosted.restarting)
  )
}
