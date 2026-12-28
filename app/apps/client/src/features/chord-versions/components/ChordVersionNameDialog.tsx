import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Input } from '~/ui/input'
import { ConfirmModal } from '~/ui/modal'

interface ChordVersionNameDialogProps {
  isOpen: boolean
  title: string
  message?: string
  confirmLabel: string
  initialName?: string
  isLoading?: boolean
  onConfirm: (name: string) => void
  onCancel: () => void
}

/** Asks for a chord version's name: to create one, or to rename it. */
export function ChordVersionNameDialog({
  isOpen,
  title,
  message = '',
  confirmLabel,
  initialName = '',
  isLoading,
  onConfirm,
  onCancel,
}: ChordVersionNameDialogProps) {
  const { t } = useTranslation('songs')
  const [name, setName] = useState(initialName)
  useEffectOnChange(() => {
    if (isOpen) setName(initialName)
  }, [isOpen, initialName])
  const trimmed = name.trim()
  const confirm = () => {
    if (trimmed) onConfirm(trimmed)
  }

  return (
    <ConfirmModal
      isOpen={isOpen}
      title={title}
      message={message}
      confirmLabel={confirmLabel}
      onConfirm={confirm}
      onCancel={onCancel}
      isLoading={isLoading || !trimmed}
      testId="chord-version-name-dialog"
    >
      <label className="block">
        <span className="mb-1.5 block text-xs text-fg-hint">
          {t('chordVersions.nameLabel')}
        </span>
        <Input
          autoFocus
          value={name}
          maxLength={80}
          placeholder={t('chordVersions.namePlaceholder')}
          data-testid="chord-version-name-input"
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              confirm()
            }
          }}
        />
      </label>
    </ConfirmModal>
  )
}
