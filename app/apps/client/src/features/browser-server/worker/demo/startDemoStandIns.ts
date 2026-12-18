import { answerDemoLivestream, startDemoLivestream } from './demoLivestream'
import { routeAudioServerToStandIn } from './routeAudioServer'
import { seedDemoMusic } from './seedDemoMusic'
import { initializeMusicPlayer } from '../../../../../../server/src/service/music-player'
import { wireMusicPlayer } from '../../../../../../server/src/service/music-player/wireMusicPlayer'
import type { StandIn } from '../workerTarget'

/**
 * What the demo's server puts in place of the church PC, so a visitor can
 * try its music and live stream: the sample hymns, played by the server's
 * own music player on a stand-in for the PC's audio server (the page plays
 * their sound: DemoMusicSound), and a stand-in OBS and YouTube
 * (demoLivestream), whose routes it answers.
 */
export function startDemoStandIns(): StandIn {
  seedDemoMusic()
  routeAudioServerToStandIn()
  wireMusicPlayer()
  void initializeMusicPlayer()
  void startDemoLivestream()
  return answerDemoLivestream
}
