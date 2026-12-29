import { bringAiMixingOnConnect } from './broadcast/aiMixing/bringAiMixing'
import { broadcastOnConnect } from './broadcast/engine/broadcastOnConnect'
import { watchBroadcastEvents } from './broadcast/engine/watchBroadcastEvents'
import { onBroadcastMeterFrame } from './broadcast/meters/broadcastMeterFrames'
import { watchOperator } from './changes/watchOperator'
import { connectConsole } from './console/consoleConnection'
import { runSlotsOnConnect } from './hostfx/chain/runSlotsOnConnect'
import { watchEngineEvents } from './hostfx/engine/watchEngineEvents'
import { onHostFxMeterFrame } from './hostfx/meters/hostFxMeterFrames'
import { mixingLogger } from './logger'
import { restoreRoutingOnConnect } from './measure/routing/restoreRoutingOnConnect'
import { onMeterFrame } from './meters/consoleMeters'
import { followConnection } from './meters/followConnection'
import { restoreListeningOnConnect } from './mixAnalysis/listen/restoreListeningOnConnect'
import { endInterruptedSolo } from './mixAnalysis/listen/solo/endInterruptedSolo'
import { onInputMeterFrame } from './mixers/inputs/meters/inputMeterFrames'
import { watchInputEvents } from './mixers/inputs/meters/watchInputEvents'
import { onMixingEvent } from './mixingEvents'
import { watchPlaybookChecks } from './playbooks/checks/watchPlaybookChecks'
import { stopSessionRuns } from './playbooks/runs/stopSessionRuns'
import { repairImports } from './recordings/aiMixing/repairImports'
import { interruptStaleRecordings } from './recordings/interruptStaleRecordings'
import { watchPlaybackEvents } from './recordings/playback/watchPlaybackEvents'
import { watchRecordingEvents } from './recordings/recorder/watchRecordingEvents'
import { getSavedConsole } from './savedConsole'
import { backupOnConnect } from './scenes/backupOnConnect'
import { broadcastMixingChanged, broadcastMixingMeters } from '../../websocket'
import { startMixerAutomations } from '../automations/mixer/startMixerAutomations'

/**
 * At start-up, on the church computer and in the demo's browser server
 * alike: pages hear that the mixer changed and read it again through the
 * permission-checked API, and get the meters they watch, the console's, the
 * Host FX engine's and this computer's sound inputs'; the mixers' automations
 * follow the service; watches for the operator's moves on the console, streams
 * the watched meters across reconnects, follows the recordings and playback the
 * audio process runs (marking those left running interrupted), checks once the
 * sound of the recordings brought from AI Mixing, ticks the
 * playbook steps the app's state shows done, follows the Host FX engine's
 * events, backs up each saved console, puts back the test routing an
 * interrupted measurement or an agent's listen left on it and runs its effect chains and the
 * broadcast mix as it connects, brings AI Mixing's virtual mixer over the
 * first time, and connects this computer's console again, if one was chosen.
 */
export async function startMixing(): Promise<void> {
  onMixingEvent(broadcastMixingChanged)
  onMeterFrame(broadcastMixingMeters)
  onHostFxMeterFrame((frame) => broadcastMixingMeters({ set: 'hostfx', frame }))
  onBroadcastMeterFrame((frame) =>
    broadcastMixingMeters({ set: 'broadcast', frame }),
  )
  onInputMeterFrame((frame) => broadcastMixingMeters({ set: 'inputs', frame }))
  startMixerAutomations()
  watchOperator()
  followConnection()
  interruptStaleRecordings()
  repairImports().catch((error) =>
    mixingLogger.error("The recordings from AI Mixing can't be checked", {
      error: String(error),
    }),
  )
  watchRecordingEvents()
  watchPlaybackEvents()
  watchPlaybookChecks()
  stopSessionRuns()
  backupOnConnect()
  watchEngineEvents()
  runSlotsOnConnect()
  restoreRoutingOnConnect()
  restoreListeningOnConnect()
  endInterruptedSolo()
  watchBroadcastEvents()
  watchInputEvents()
  broadcastOnConnect()
  bringAiMixingOnConnect()
  const saved = getSavedConsole()
  if (!saved) return
  mixingLogger.info('Connecting the saved mixer', saved)
  await connectConsole(saved)
}
