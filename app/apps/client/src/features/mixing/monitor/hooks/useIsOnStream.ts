import { useObsSound } from '~/features/livestream/hooks/useObsSound'

/** Whether OBS plays this virtual mixer: then what it mixes is the stream. */
export function useIsOnStream(mixerId: string): boolean {
  const { data: stream } = useObsSound(true).sound
  return (
    stream?.obsConnected === true &&
    stream.source === 'church-hub' &&
    stream.mixer === mixerId
  )
}
