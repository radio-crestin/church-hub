import { Flag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { GoBackButton } from './GoBackButton'
import { LogRow } from './LogRow'
import { MarkerDetails } from './MarkerDetails'
import { useMarkerActions } from '../../hooks/useMarkerActions'
import { openMarker, useOpenMarker } from '../../hooks/useOpenMarker'
import type { MixLocator } from '../../types'

interface MarkerRowProps {
  marker: MixLocator
  canEdit: boolean
  /** The mixer answers and this person may change it. */
  canGoBack: boolean
}

/** A marker in the change log with its note, and the way back to its moment, as one change with Undo. A tap opens its name, its note and Remove. */
export function MarkerRow({ marker, canEdit, canGoBack }: MarkerRowProps) {
  const { t } = useTranslation('mixing')
  const { goBack, save, remove } = useMarkerActions()
  const opened = useOpenMarker()
  const isOpen = canEdit && opened?.id === marker.id
  const name = marker.name || t('changes.marker')
  const testId = `mixing-log-marker-${marker.id}`
  return (
    <li data-testid={testId} className="border-b border-line last:border-b-0">
      <LogRow
        at={marker.at}
        icon={Flag}
        onToggle={
          canEdit
            ? () => openMarker(isOpen ? null : { id: marker.id, isNew: false })
            : undefined
        }
        isOpen={isOpen}
        toggleTestId={`${testId}-open`}
        action={
          canGoBack && (
            <GoBackButton
              name={name}
              disabled={goBack.isPending}
              onClick={() => goBack.mutate(marker)}
            />
          )
        }
      >
        {name}
        {marker.note && !isOpen && (
          <span
            className={`text-fg-label ${canEdit ? 'line-clamp-2' : 'block whitespace-pre-line'}`}
          >
            {marker.note}
          </span>
        )}
      </LogRow>
      {isOpen && (
        <MarkerDetails
          marker={marker}
          isNew={opened.isNew}
          isRemoving={remove.isPending}
          onSave={(change) => save.mutate({ id: marker.id, ...change })}
          onRemove={() => remove.mutate(marker)}
          onClose={() => openMarker(null)}
          testId={testId}
        />
      )}
    </li>
  )
}
