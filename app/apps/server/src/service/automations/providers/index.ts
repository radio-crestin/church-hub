import { backupProvider } from './backupProvider'
import { contentSceneProvider } from './contentSceneProvider'
import { mixerProvider } from './mixerProvider'
import { musicProvider } from './musicProvider'
import { presentationProvider } from './presentationProvider'
import { screenProvider } from './screenProvider'
import {
  biblePresentProvider,
  countdownProvider,
  songUpdatesProvider,
} from './settingProviders'
import { streamSceneProvider } from './streamSceneProvider'
import { streamUploadProvider } from './streamUploadProvider'
import { syncProvider } from './syncProvider'
import { webhookProvider } from './webhookProvider'
import { youtubeProvider } from './youtubeProvider'
import type { AutomationProvider } from '../list/types'

/** Every kind of automation, in the order its group lists them. */
export const PROVIDERS: AutomationProvider[] = [
  mixerProvider,
  contentSceneProvider,
  streamSceneProvider,
  youtubeProvider,
  streamUploadProvider,
  presentationProvider,
  countdownProvider,
  screenProvider,
  biblePresentProvider,
  musicProvider,
  songUpdatesProvider,
  backupProvider,
  syncProvider,
  webhookProvider,
]

/** Who keeps the automation a key names. */
export const providerOf = (key: string) =>
  PROVIDERS.find(({ kind }) => kind === key.split(':', 1)[0]) ?? null
