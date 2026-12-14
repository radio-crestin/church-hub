import { answerDemoLivestream, startDemoLivestream } from './demoLivestream'
import { demoServes } from './demoServes'
import { routeAudioServerToStandIn } from './routeAudioServer'
import { seedDemoMusic } from './seedDemoMusic'
import { initializeMusicPlayer } from '../../../../../../server/src/service/music-player'
import { wireMusicPlayer } from '../../../../../../server/src/service/music-player/wireMusicPlayer'
import type { PcStandIns } from '../workerTarget'

/**
 * What the demo's server puts in place of the church PC, so a visitor can
 * try its music and live stream: the sample hymns, played by the server's
 * own music player on a silent stand-in for the PC's audio server, and a
 * stand-in OBS and YouTube (demoLivestream).
 */
export function startDemoStandIns(): PcStandIns {
  seedDemoMusic()
  routeAudioServerToStandIn()
  wireMusicPlayer()
  void initializeMusicPlayer()
  void startDemoLivestream()
  return { answer: answerDemoLivestream, serves: demoServes }
}
