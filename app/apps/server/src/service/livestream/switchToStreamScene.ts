import { switchScene } from './obs'
import { broadcastOBSCurrentScene } from '../../websocket'
import { mayRun } from '../automations/gate/mayRun'
import {
  STREAM_START_SCENE,
  STREAM_STOP_SCENE,
} from '../automations/providers/streamSceneKeys'
import { recordRun } from '../automations/runs/recordRun'

const MOMENTS = {
  start: { key: STREAM_START_SCENE, cause: { kind: 'streamStarted' } },
  stop: { key: STREAM_STOP_SCENE, cause: { kind: 'streamStopped' } },
} as const

/** The scene a livestream starts or ends with, unless its automation is off or paused. */
export async function switchToStreamScene(
  moment: keyof typeof MOMENTS,
  scene: string,
): Promise<void> {
  const { key, cause } = MOMENTS[moment]
  if (!mayRun('scenes', key)) return
  await switchScene(scene)
  broadcastOBSCurrentScene(scene)
  recordRun({
    type: 'scenes',
    automations: [key],
    cause,
    result: { kind: 'sceneSwitched', scene },
  })
}
