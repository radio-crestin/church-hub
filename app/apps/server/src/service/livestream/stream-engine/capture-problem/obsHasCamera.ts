import { isSameCamera } from './isSameCamera'
import { createLogger } from '../../../../utils/logger'
import { cameraDevice } from '../../../mixing/obs/inventory/cameraDevice'
import { CAMERA_KINDS } from '../../../mixing/obs/inventory/inputKinds'
import { obsRequester } from '../../../mixing/obs/obsRequester'
import { obsConnection } from '../../obs/websocket-client'

const logger = createLogger('stream-engine')

interface ObsInput {
  inputName: string
  inputKind: string
}

/** Whether the OBS Church Hub talks to has this camera among its sources. */
export async function obsHasCamera(id: string): Promise<boolean> {
  if (!obsConnection.isConnected()) return false
  try {
    const obs = obsRequester()
    const { inputs } = await obs.request<{ inputs: ObsInput[] }>('GetInputList')
    const cameras = inputs.filter(({ inputKind }) =>
      CAMERA_KINDS.has(inputKind.replace(/_v\d+$/, '')),
    )
    const devices = await Promise.all(
      cameras.map(({ inputName }) => cameraDevice(obs, inputName)),
    )
    return devices.some((device) => !!device && isSameCamera(id, device))
  } catch (error) {
    logger.warning(`OBS's cameras not read: ${error}`)
    return false
  }
}
