import { useTranslation } from 'react-i18next'

import type { SettingsStatus } from '~/features/settings/registry'
import { useMixerConnectionStatus } from './useMixerConnectionStatus'
import { useOBSConnection } from './useOBSConnection'
import { useOBSScenes } from './useOBSScenes'
import { useObsRelaySetup } from './useObsRelaySetup'
import { useStreamSourceConfig } from './useStreamSourceConfig'
import { useYouTubeAuth } from './useYouTubeAuth'

/**
 * The state of what each Live Stream settings page sets up, as the settings
 * overview, the settings sidebar and the Live Stream page show it.
 */

export function useYouTubeSettingsStatus(): SettingsStatus {
  const { t } = useTranslation('livestream')
  const { isAuthenticated, isAuthenticating, channelName } = useYouTubeAuth()
  if (isAuthenticated) {
    return {
      tone: 'ok',
      label: channelName
        ? t('settingsPages.status.connectedAs', { name: channelName })
        : t('settingsPages.status.connected'),
    }
  }
  return {
    tone: isAuthenticating ? 'busy' : 'off',
    label: t('settingsPages.status.notConnected'),
  }
}

export function useOBSSettingsStatus(): SettingsStatus {
  const { t } = useTranslation('livestream')
  const { isConnected, isConnecting } = useOBSConnection()
  if (isConnected)
    return { tone: 'ok', label: t('settingsPages.status.connected') }
  if (isConnecting)
    return { tone: 'busy', label: t('settingsPages.status.connecting') }
  return { tone: 'off', label: t('settingsPages.status.notConnected') }
}

export function useMixerSettingsStatus(): SettingsStatus {
  const { t } = useTranslation('livestream')
  const { isEnabled, isConnected } = useMixerConnectionStatus()
  if (!isEnabled) return { tone: 'off', label: t('settingsPages.status.off') }
  if (isConnected)
    return { tone: 'ok', label: t('settingsPages.status.connected') }
  return { tone: 'error', label: t('settingsPages.status.notAnswering') }
}

export function useScenesSettingsStatus(): SettingsStatus {
  const { t } = useTranslation('livestream')
  const { scenes } = useOBSScenes()
  return {
    tone: scenes.length ? 'ok' : 'off',
    label: t('settingsPages.scenes.count', { count: scenes.length }),
  }
}

/** The source picked; OBS → Church Hub is green once OBS streams there. */
export function useStreamSourceSettingsStatus(): SettingsStatus {
  const { t } = useTranslation('livestream')
  const { config } = useStreamSourceConfig()
  const relay = config?.source === 'obs-relay'
  const { setup } = useObsRelaySetup(relay)
  if (!config) return { tone: 'off', label: '' }
  return {
    tone: relay && !setup?.usesChurchHub ? 'off' : 'ok',
    label: t(`sourceSettings.source.${config.source}.title`),
  }
}
