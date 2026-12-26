import { answerAudioRequest } from './demoAudioServer'
import { AUDIO_SERVER_URL } from '../../../../../../server/src/service/music-player/audioServerUrl'

const urlOf = (input: RequestInfo | URL) =>
  input instanceof Request ? input.url : String(input)

/**
 * The server's calls to the PC's audio server go to the demo's stand-in
 * (demoAudioServer) instead of the network, where nothing answers.
 */
export function routeAudioServerToStandIn(): void {
  const networkFetch = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    urlOf(input).startsWith(`${AUDIO_SERVER_URL}/`)
      ? answerAudioRequest(new Request(input, init))
      : networkFetch(input, init)) as typeof fetch
}
