import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { BrowserAction } from './BrowserAction'
import { EffectBrowserItem } from './EffectBrowserItem'
import { InstallPluginButton } from './InstallPluginButton'
import { ManagePluginsDialog } from './ManagePluginsDialog'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { useHostFxSettings } from '../hooks/useHostFxSettings'
import type { InstalledPlugin } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface PluginsSectionProps {
  plugins: InstalledPlugin[]
  /** Why none show (not allowed, not scanned yet), in the server's words. */
  note: string | undefined
  disabled: boolean
  onAdd: (effect: string) => void
}

/**
 * The browser's VST3 and CLAP effects found on this computer. Only an
 * administrator allows them and scans for them: they are other companies' code.
 */
export function PluginsSection({
  plugins,
  note,
  disabled,
  onAdd,
}: PluginsSectionProps) {
  const { t } = useTranslation('mixing')
  const { data: settings } = useHostFxSettings()
  const allow = useHostFxAction<object>('host_fx_settings')
  const { showToast } = useToast()
  const scan = useHostFxAction<object>('host_fx_plugins')
  const [managing, setManaging] = useState(false)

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
      {settings?.canAllow && !settings.pluginsAllowed && (
        <BrowserAction
          disabled={allow.isPending}
          onClick={() =>
            allow.mutate(
              { pluginsAllowed: true },
              {
                onError: (error) =>
                  showToast(hostFxErrorText(error, t), 'error'),
              },
            )
          }
          data-testid="hostfx-allow-plugins"
        >
          {t('hostFx.browser.allow')}
        </BrowserAction>
      )}
      {settings?.canAllow && settings.pluginsAllowed && (
        <>
          <InstallPluginButton />
          <BrowserAction
            disabled={scan.isPending}
            onClick={() =>
              scan.mutate(
                { rescan: true },
                {
                  onSuccess: () =>
                    showToast(t('hostFx.browser.scanned'), 'success'),
                  onError: (error) =>
                    showToast(hostFxErrorText(error, t), 'error'),
                },
              )
            }
            data-testid="hostfx-scan-plugins"
          >
            {scan.isPending
              ? t('hostFx.browser.scanning')
              : t('hostFx.browser.scan')}
          </BrowserAction>
          <BrowserAction
            onClick={() => setManaging(true)}
            data-testid="hostfx-manage-plugins-open"
          >
            {t('hostFx.plugins.manageOpen')}
          </BrowserAction>
          {managing && (
            <ManagePluginsDialog onClose={() => setManaging(false)} />
          )}
        </>
      )}
    </div>
  )
}
