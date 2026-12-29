import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { BrowserAction } from './BrowserAction'
import { EffectBrowserItem } from './EffectBrowserItem'
import { useHostFxSettings } from '../hooks/useHostFxSettings'
import type { InstalledPlugin } from '../types'

interface PluginsSectionProps {
  plugins: InstalledPlugin[]
  /** Why none show (not allowed, not scanned yet), in the server's words. */
  note: string | undefined
  disabled: boolean
  onAdd: (effect: string) => void
}

/**
 * The VST3 and CLAP effects found on this computer, in "Add an effect". An
 * administrator allows, installs and scans for them in Settings › Mixing ›
 * Effects on this computer (PluginActions).
 */
export function PluginsSection({
  plugins,
  note,
  disabled,
  onAdd,
}: PluginsSectionProps) {
  const { t } = useTranslation('mixing')
  const { data: settings } = useHostFxSettings()
  const navigate = useNavigate()

  return (
    <div data-testid="hostfx-browser-plugins">
      <h3 className="px-2 pb-1 text-[13px] font-medium text-fg">
        {t('hostFx.browser.plugins')}
      </h3>
      {plugins.length > 0 && (
        <ul>
          {plugins.map((plugin) => (
            <EffectBrowserItem
              key={plugin.id}
              effect={plugin.id}
              name={plugin.name}
              tag={plugin.format.toUpperCase()}
              info={`${plugin.name}: ${plugin.vendor}`}
              disabled={disabled}
              onAdd={() => onAdd(plugin.id)}
            />
          ))}
        </ul>
      )}
      {plugins.length === 0 && (
        <p className="px-2 text-xs text-fg-hint">
          {note ?? t('hostFx.browser.noPlugins')}
        </p>
      )}
      {settings?.canAllow && (
        <BrowserAction
          onClick={() => void navigate({ to: '/settings/mixing/effects' })}
          data-testid="hostfx-manage-plugins-open"
        >
          {t('hostFx.plugins.manageOpen')}
        </BrowserAction>
      )}
    </div>
  )
}
