import { Check, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { ConfirmModal } from '~/ui/modal'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixerConfigurationActions } from '../hooks/useMixerConfigurationActions'
import type { Mixer, MixerConfiguration } from '../types'
import { configurationName } from '../utils/configurationName'

interface ConfigurationRowProps {
  mixer: Mixer
  configuration: MixerConfiguration
  /** Not connected, or a preview already asked for. */
  disabled: boolean
  onSwitch: () => void
  onSaveOver: () => void
}

/** One configuration: switch to it, or, the one the mixer is on, "edited" with Save and Back to it; rename and delete in its menu. */
export function ConfigurationRow({
  mixer,
  configuration,
  disabled,
  onSwitch,
  onSaveOver,
}: ConfigurationRowProps) {
  const { t } = useTranslation('mixing')
  const actions = useMixerConfigurationActions()
  const [draft, setDraft] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const { canControl } = useMixingConsole()
  const name = configurationName(configuration, t)
  const isOn = mixer.activeConfigId === configuration.id
  const isEdited = isOn && mixer.editedSince > 0
  const testId = `mixer-config-${configuration.id}`

  const commit = () => {
    const name = draft?.trim()
    if (name && name !== configuration.name) {
      actions.rename.mutate({
        mixerId: mixer.id,
        configId: configuration.id,
        name,
      })
    }
    setDraft(null)
  }
  const items: ActionMenuItem[] = [
    {
      id: 'rename',
      label: t('mixers.rename'),
      icon: <Pencil className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: () => setDraft(configuration.name),
      testId: `${testId}-rename`,
    },
    {
      id: 'delete',
      label: t('mixers.delete'),
      icon: <Trash2 className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: () => setIsDeleting(true),
      testId: `${testId}-delete`,
    },
  ]

  if (draft !== null) {
    return (
      <li className="px-1 py-1">
        <input
          autoFocus
          value={draft}
          maxLength={120}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'Escape') {
              event.stopPropagation()
              setDraft(null)
            }
          }}
          aria-label={t('mixers.nameLabel')}
          data-testid={`${testId}-name`}
          className="h-8 w-full rounded-md border border-line bg-field px-2 text-base text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus md:text-sm max-md:h-11"
        />
      </li>
    )
  }

  return (
    <li
      data-testid={testId}
      data-on={isOn || undefined}
      data-edited={isEdited || undefined}
      className="rounded-lg"
    >
      <div className="flex min-h-9 items-center gap-1 max-md:min-h-11">
        <button
          type="button"
          disabled={disabled || (isOn && !isEdited)}
          onClick={onSwitch}
          aria-current={isOn || undefined}
          data-testid={`${testId}-switch`}
          className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:hover:bg-transparent max-md:min-h-11"
        >
          <Check
            aria-hidden="true"
            strokeWidth={1.5}
            className={`h-4 w-4 shrink-0 ${isOn ? 'text-fg' : 'invisible'}`}
          />
          <span className={`truncate ${isOn ? 'text-fg' : 'text-fg-label'}`}>
            {name}
          </span>
        </button>
        {!configuration.isDefault && canControl && (
          <ActionMenu
            items={items}
            label={t('mixers.configMenu', { name })}
            testId={`${testId}-menu`}
            size="compact"
          />
        )}
      </div>
      {isEdited && (
        <div className="flex items-center gap-1 pb-1 pl-8">
          <span className="min-w-0 flex-1 text-xs text-fg-hint">
            {t('mixers.editedCount', { count: mixer.editedSince })}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={onSaveOver}
            data-testid={`${testId}-save`}
            className="max-md:h-11"
          >
            {t('mixers.save')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onSwitch}
            data-testid={`${testId}-back`}
            className="max-md:h-11"
          >
            {t('mixers.backToIt')}
          </Button>
        </div>
      )}
      <ConfirmModal
        isOpen={isDeleting}
        variant="danger"
        title={t('mixers.deleteTitle', { name })}
        message={isOn ? t('mixers.deleteOn') : t('mixers.deleteOther')}
        confirmLabel={t('mixers.delete')}
        onCancel={() => setIsDeleting(false)}
        onConfirm={() => {
          setIsDeleting(false)
          actions.remove.mutate({
            mixerId: mixer.id,
            configId: configuration.id,
          })
        }}
        testId="mixer-config-delete"
      />
    </li>
  )
}
