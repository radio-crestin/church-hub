import type { CaptureDevices } from '../types'

/**
 * The e2e suite's camera (CHURCH_HUB_TEST_CAMERA=1, set only for a test
 * server): FFmpeg's test pattern and a 440 Hz tone, in place of devices.
 */
export const isTestCamera = () => process.env.CHURCH_HUB_TEST_CAMERA === '1'

export const TEST_CAMERA_DEVICES: CaptureDevices = {
  video: [{ id: 'test', name: 'Test camera' }],
  audio: [{ id: 'test', name: 'Test tone' }],
}
