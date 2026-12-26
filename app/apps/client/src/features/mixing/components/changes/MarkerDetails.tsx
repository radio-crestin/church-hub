import { Trash2 } from 'lucide-react'
import type { FocusEvent, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { Input } from '~/ui/input'
import type { MixLocator } from '../../types'

type TextField = HTMLInputElement | HTMLTextAreaElement

interface MarkerDetailsProps {
  marker: MixLocator
  /** Just put with the flag: the note has the focus. */
  isNew: boolean
  isRemoving: boolean
  onSave: (change: { name?: string; note?: string }) => void
  onRemove: () => void
  onClose: () => void
  testId: string
}

/** An open marker: its name, its note (people and agents read it) and Remove. Leaving a field saves it; Enter closes too, Escape leaves it as it was. */
export function MarkerDetails({
  marker,
  isNew,
  isRemoving,
  onSave,
  onRemove,
  onClose,
  testId,
}: MarkerDetailsProps) {
  const { t } = useTranslation('mixing')
  const name = marker.name || t('changes.marker')
  const saveName = ({ currentTarget }: FocusEvent<TextField>) => {
    const next = currentTarget.value.trim()
    if (next && next !== name) onSave({ name: next })
  }
  const saveNote = ({ currentTarget }: FocusEvent<TextField>) => {
    const next = currentTarget.value.trim()
    if (next !== marker.note) onSave({ note: next })
  }
  const onKeyDown = (event: KeyboardEvent<TextField>) => {
    const field = event.currentTarget
    if (event.key === 'Escape') field.value = field.defaultValue
    else if (event.key !== 'Enter' || event.shiftKey) return
    event.preventDefault()
    event.stopPropagation()
    field.blur()
    onClose()
  }
  return (
    <div className="flex flex-col gap-2 pb-2">
      <div className="flex items-center gap-1">
        <Input
          aria-label={t('timeline.locatorName')}
          defaultValue={name}
          onBlur={saveName}
          onKeyDown={onKeyDown}
          data-testid={`${testId}-name`}
          className="min-w-0 flex-1 max-md:h-11"
        />
        <HeaderIconButton
          label={t('timeline.removeLocator')}
          disabled={isRemoving}
          onClick={onRemove}
          data-testid={`${testId}-remove`}
        >
          <Trash2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </div>
      <textarea
        aria-label={t('changes.markerNote')}
        placeholder={t('changes.markerNotePlaceholder')}
        defaultValue={marker.note}
        rows={2}
        maxLength={2000}
        autoFocus={isNew}
        onBlur={saveNote}
        onKeyDown={onKeyDown}
        data-testid={`${testId}-note`}
        className="w-full resize-y rounded-[10px] bg-field px-3 py-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:text-sm"
      />
    </div>
  )
}
