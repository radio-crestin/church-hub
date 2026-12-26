import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { HostFxDialog } from './HostFxDialog'
import { InlineTextForm } from '../../agents/components/InlineTextForm'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { usePluginCatalog } from '../hooks/usePluginCatalog'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface ManagePluginsDialogProps {
  onClose: () => void
}

/**
 * An administrator's plug-ins: the ones installed from Church Hub (which it
 * can remove) and the folders searched (adding the ones other plug-ins are in).
 */
export function ManagePluginsDialog({ onClose }: ManagePluginsDialogProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const catalog = usePluginCatalog(true)
  const uninstall = useHostFxAction<{ uninstall: string }>('host_fx_plugins')
  const folders = useHostFxAction<{ add?: string; remove?: string }>(
    'host_fx_plugin_folders',
  )
  const [confirming, setConfirming] = useState<string | null>(null)
  const fail = (error: unknown) => showToast(hostFxErrorText(error, t), 'error')
  const ours = catalog.data?.plugins.filter((plugin) => plugin.removable) ?? []
  // A standard folder that isn't on this computer says nothing: only the ones there, Church Hub's and those added.
  const shownFolders =
    catalog.data?.folders.filter((f) => f.exists || f.own || !f.standard) ?? []

  return (
    <HostFxDialog
      title={t('hostFx.plugins.manage')}
      description={t('hostFx.plugins.manageHint')}
      onClose={onClose}
      testId="hostfx-manage-plugins"
      footer={
        <Button variant="secondary" size="sm" onClick={onClose}>
          {t('hostFx.plugins.done')}
        </Button>
      }
    >
      <h3 className="text-[13px] font-medium text-fg">
        {t('hostFx.plugins.ours')}
      </h3>
      {ours.length === 0 && (
        <p className="mt-1 text-sm text-fg-hint">
          {t('hostFx.plugins.noneOurs')}
        </p>
      )}
      <ul className="mt-1">
        {ours.map((plugin) => (
          <li
            key={plugin.id}
            className="flex min-h-9 items-center gap-2 border-b border-line py-1 last:border-b-0"
            data-testid={`hostfx-own-plugin-${plugin.id}`}
          >
            <span className="min-w-0 flex-1 truncate text-sm text-fg">
              {plugin.name}
              <span className="ml-2 text-xs text-fg-hint">
                {plugin.format.toUpperCase()}
              </span>
            </span>
            {confirming === plugin.id ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirming(null)}
                  className="max-md:h-11"
                >
                  {t('hostFx.plugins.keep')}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={uninstall.isPending}
                  data-testid="hostfx-uninstall-confirm"
                  onClick={() =>
                    uninstall.mutate(
                      { uninstall: plugin.id },
                      {
                        onSuccess: () =>
                          showToast(
                            t('hostFx.plugins.removed', { name: plugin.name }),
                            'success',
                          ),
                        onError: fail,
                        onSettled: () => setConfirming(null),
                      },
                    )
                  }
                  className="max-md:h-11"
                >
                  {t('hostFx.plugins.removeFiles')}
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                data-testid="hostfx-uninstall"
                onClick={() => setConfirming(plugin.id)}
                className="max-md:h-11"
              >
                {t('hostFx.plugins.remove')}
              </Button>
            )}
          </li>
        ))}
      </ul>

      <h3 className="mt-5 text-[13px] font-medium text-fg">
        {t('hostFx.plugins.folders')}
      </h3>
      <ul className="mt-1">
        {shownFolders.map((folder) => (
          <li
            key={folder.path}
            className="flex min-h-9 items-center gap-2 border-b border-line py-1 last:border-b-0"
            data-testid="hostfx-plugin-folder"
          >
            <span
              className="min-w-0 flex-1 truncate font-mono text-xs text-fg-body"
              data-tooltip={folder.path}
            >
              {folder.path}
            </span>
            {folder.own || folder.standard ? (
              <span className="shrink-0 text-xs text-fg-hint">
                {folder.own
                  ? t('hostFx.plugins.ownFolder')
                  : t('hostFx.plugins.standardFolder')}
              </span>
            ) : (
              <>
                {!folder.exists && (
                  <span className="shrink-0 text-xs text-fg-hint">
                    {t('hostFx.plugins.missingFolder')}
                  </span>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={folders.isPending}
                  data-testid="hostfx-remove-folder"
                  onClick={() =>
                    folders.mutate({ remove: folder.path }, { onError: fail })
                  }
                  className="max-md:h-11"
                >
                  {t('hostFx.plugins.remove')}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <InlineTextForm
          label={t('hostFx.plugins.addFolder')}
          placeholder={t('hostFx.plugins.folderPlaceholder')}
          submitLabel={t('hostFx.plugins.add')}
          onSubmit={(path) =>
            folders.mutateAsync({ add: path }).catch((error) => {
              fail(error)
              throw error
            })
          }
          testId="hostfx-add-folder"
        />
      </div>
    </HostFxDialog>
  )
}
