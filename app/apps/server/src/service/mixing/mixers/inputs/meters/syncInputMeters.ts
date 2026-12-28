import { setWatchedInputs, watchedInputs } from './watchedInputs'
import { audioRequest } from '../../../audio/audioSidecarClient'
import { listAudioDevices } from '../../../audio/listAudioDevices'
import { mixingLogger } from '../../../logger'
import { isWatchedByAnyone } from '../../../meters/meterWatches'
import { computerInputs } from '../computerInputs'
import { consoleInput } from '../consoleInput'

/** The devices a virtual mixer can take in, each with its key in the frames. */
async function inputDevices(): Promise<Map<string, string>> {
  const console = await consoleInput()
  const devices = computerInputs(
    await listAudioDevices(),
    console?.deviceId ?? null,
  )
  return new Map([
    ...(console ? [[console.deviceId, 'console'] as const] : []),
    ...devices.flatMap(({ device }) =>
      device ? [[device.id, device.id] as const] : [],
    ),
  ])
}

async function sync(): Promise<void> {
  const wanted = isWatchedByAnyone('inputs')
  if (!wanted && watchedInputs().size === 0) return
  const next = wanted ? await inputDevices() : new Map<string, string>()
  const deviceIds = [...next.keys()]
  if (deviceIds.join('\n') === [...watchedInputs().keys()].join('\n')) return
  setWatchedInputs(next)
  await audioRequest('devices.watchLevels', { deviceIds })
}

let queue: Promise<void> = Promise.resolve()

/**
 * The audio process listens to the computer's sound inputs only while a page
 * watches the `inputs` set (the window that chooses what goes into a virtual
 * mixer): nothing is opened otherwise. Asked again as the inputs change.
 */
export function syncInputMeters(): Promise<void> {
  queue = queue.then(sync).catch((error) => {
    setWatchedInputs(new Map())
    mixingLogger.warn('The sound inputs could not be listened to', {
      error: String(error),
    })
  })
  return queue
}
