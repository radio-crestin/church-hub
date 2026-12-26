import { parseStreamSourceConfig } from './parseStreamSourceConfig'
import { createLogger } from '../../../../utils/logger'
import { getSetting, upsertSetting } from '../../../settings'
import type { CameraSettings, StreamSourceConfig } from '../types'

const logger = createLogger('stream-engine')

/** This computer's own (never synced with the church: its devices, its port). */
export const STREAM_SOURCE_SETTING = 'livestream_source'

export type StreamSourceConfigUpdate = Partial<
  Omit<StreamSourceConfig, 'camera'> & { camera: Partial<CameraSettings> }
>

export function getStreamSourceConfig(): StreamSourceConfig {
  const stored = getSetting('app_settings', STREAM_SOURCE_SETTING)?.value
  try {
    return parseStreamSourceConfig(stored ? JSON.parse(stored) : null)
  } catch (error) {
    logger.error(
      `Stored stream source settings unreadable, using the defaults: ${error}`,
    )
    return parseStreamSourceConfig(null)
  }
}

/** Saves a change (throws on a wrong value) and returns the settings. */
export function updateStreamSourceConfig(
  update: StreamSourceConfigUpdate,
): StreamSourceConfig {
  const current = getStreamSourceConfig()
  const next = parseStreamSourceConfig({
    ...current,
    ...update,
    camera: {
      ...current.camera,
      // Another device without its name: the old one's is not its own.
      ...(update.camera?.videoDevice !== undefined && {
        videoDeviceName: null,
      }),
      ...(update.camera?.audioDevice !== undefined && {
        audioDeviceName: null,
      }),
      ...update.camera,
    },
  })
  const saved = upsertSetting('app_settings', {
    key: STREAM_SOURCE_SETTING,
    value: JSON.stringify(next),
  })
  if (!saved.success) throw new Error(saved.error ?? 'Saving failed')
  logger.info(`Stream source settings saved (source ${next.source})`)
  return next
}
