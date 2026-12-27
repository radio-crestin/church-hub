import {
  getHlsConfig,
  type HlsConfig,
  upsertHlsConfig,
} from '../../livestream/hls'
import type { AutomationProvider } from '../list/types'

/** Only its switch: the saved bucket and its secret stay as they are. */
function switched(config: HlsConfig, isEnabled: boolean) {
  const { secretAccessKey: _, lastHlsUrl: __, ...storage } = config
  return { ...storage, isEnabled }
}

/** The stream's copy in the church's own storage, once it is set up. */
export const streamUploadProvider: AutomationProvider = {
  kind: 'streamUpload',
  type: 'scenes',
  view: ['settings.view', 'livestream.use'],
  change: 'settings.edit',
  keepsRunning: true,
  list: () => {
    const config = getHlsConfig()
    if (!config) return []
    return [
      {
        key: 'streamUpload',
        what: { kind: 'streamUpload' },
        enabled: config.isEnabled,
        problems: [],
      },
    ]
  },
  setEnabled: (_, enabled) => {
    const config = getHlsConfig()
    if (config) upsertHlsConfig(switched(config, enabled))
  },
}
