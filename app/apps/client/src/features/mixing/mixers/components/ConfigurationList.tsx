import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfigurationRow } from './ConfigurationRow'
import { SwitchPreviewModal } from './SwitchPreviewModal'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixerConfigurationActions } from '../hooks/useMixerConfigurationActions'
import type { ConfigurationSwitch, Mixer } from '../types'

interface ConfigurationListProps {
  mixer: Mixer
  /** A switch was applied: the picker closes. */
  onSwitched: () => void
}

/**
 * A mixer's configurations: the one it is on (with "edited", Save and
 * Back to it once something moved since), the others to switch to after a
 * preview, and a new one, which keeps how the mixer is now.
 */
export function ConfigurationList({
  mixer,
  onSwitched,
}: ConfigurationListProps) {
  const { t } = useTranslation('mixing')
  const actions = useMixerConfigurationActions()
  const [draft, setDraft] = useState<string | null>(null)
  const [preview, setPreview] = useState<ConfigurationSwitch | null>(null)
  const { canControl } = useMixingConsole()
  const ready = mixer.connected && canControl
  const testId = `mixer-configs-${mixer.kind}`

  const askSwitch = (configId: number) =>
    actions.preview.mutate(
      { mixerId: mixer.id, configId },
      { onSuccess: setPreview },
    )
  const saveNew = () => {
    const name = draft?.trim()
    if (name) {
      actions.save.mutate({ mixerId: mixer.id, configuration: { name } })
    }
    setDraft(null)
  }

  return (
    <div data-testid={testId} className="pb-1">
      <ul>
        {mixer.configurations.map((configuration) => (
          <ConfigurationRow
            key={configuration.id}
            mixer={mixer}
            configuration={configuration}
            disabled={!ready || actions.preview.isPending}
            onSwitch={() => askSwitch(configuration.id)}
            onSaveOver={() =>
              actions.save.mutate({
                mixerId: mixer.id,
                configuration: { configId: configuration.id },
              })
            }
          />
        ))}
      </ul>
      {draft === null ? (
        canControl && (
          <button
            type="button"
            disabled={!ready}
            onClick={() => setDraft('')}
            data-testid={`${testId}-add`}
            className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-60 max-md:h-11"
          >
            <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t('mixers.newConfiguration')}
          </button>
        )
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            saveNew()
          }}
          className="flex items-center gap-1 px-1 py-1"
        >
          <input
            autoFocus
            value={draft}
            maxLength={120}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                setDraft(null)
              }
            }}
            placeholder={t('mixers.namePlaceholder')}
            aria-label={t('mixers.nameLabel')}
            data-testid={`${testId}-name`}
            className="h-8 min-w-0 flex-1 rounded-md border border-line bg-field px-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-focus md:text-sm max-md:h-11"
          />
          <button
            type="submit"
            aria-label={t('mixers.saveLabel')}
            data-testid={`${testId}-name-save`}
            className="flex h-8 w-8 items-center justify-center rounded-md text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:w-11"
          >
            <Check aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </button>
        </form>
      )}
      <SwitchPreviewModal
        preview={preview}
        isLoading={actions.apply.isPending}
        onCancel={() => setPreview(null)}
        onConfirm={() => {
          if (!preview) return
          actions.apply.mutate(
            { mixerId: mixer.id, configId: preview.configuration.id },
            {
              onSettled: () => {
                setPreview(null)
                onSwitched()
              },
            },
          )
        }}
      />
    </div>
  )
}
