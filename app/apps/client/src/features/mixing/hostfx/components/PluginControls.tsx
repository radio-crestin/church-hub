import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { PluginParams } from './PluginParams'
import { useHostFxAction } from '../hooks/useHostFxAction'
import type { PluginState } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface PluginControlsProps {
  slotId: string
  effectId: string
  name: string
  /** Its state while the engine runs it; null while it doesn't. */
  plugin: PluginState | null
  canControl: boolean
  onSet: (params: Record<string, number>) => void
}

/** An installed plug-in in a chain: how it is doing, and its own window on this computer's screen when it has one. */
export function PluginControls({
  slotId,
  effectId,
  name,
  plugin,
  canControl,
  onSet,
}: PluginControlsProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const editor = useHostFxAction<object>('host_fx_editor')
  const running = plugin?.state === 'running'
  const open = plugin?.editorOpen ?? false

  return (
    <div className="flex min-w-36 flex-col items-start justify-center gap-2">
      {running && (
        <PluginParams
          slotId={slotId}
          effectId={effectId}
          name={name}
          canControl={canControl}
          onSet={onSet}
        />
      )}
      <p className="text-xs text-fg-hint" data-testid="hostfx-plugin-state">
        {plugin
          ? (plugin.message ??
            t('hostFx.plugin.state', { state: plugin.state }))
          : t('hostFx.plugin.idle')}
      </p>
      {running && plugin?.hasEditor && canControl && (
        <Button
          variant="outline"
          size="sm"
          disabled={editor.isPending}
          onClick={() =>
            editor.mutate(
              { slotId, effectId, open: !open },
              {
                onError: (error) =>
                  showToast(hostFxErrorText(error, t), 'error'),
              },
            )
          }
          aria-label={t(
            open ? 'hostFx.plugin.closeWindowOf' : 'hostFx.plugin.openWindowOf',
            { name },
          )}
          className="max-sm:h-11"
        >
          {t(open ? 'hostFx.plugin.closeWindow' : 'hostFx.plugin.openWindow')}
        </Button>
      )}
    </div>
  )
}
