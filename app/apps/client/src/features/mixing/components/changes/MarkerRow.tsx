import { Flag, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { GoBackButton } from './GoBackButton'
import { LogRow } from './LogRow'
import { InlineTextForm } from '../../agents/components/InlineTextForm'
import { useMarkerActions } from '../../hooks/useMarkerActions'
import type { MixLocator } from '../../types'

interface MarkerRowProps {
  marker: MixLocator
  canEdit: boolean
  /** The mixer answers and this person may change it. */
  canGoBack: boolean
}

/** A marker in the change log, and the way back to its moment, as one change with Undo. A tap opens its name and Remove. */
export function MarkerRow({ marker, canEdit, canGoBack }: MarkerRowProps) {
  const { t } = useTranslation('mixing')
  const { goBack, rename, remove } = useMarkerActions()
  const [isOpen, setIsOpen] = useState(false)
  const name = marker.name || t('changes.marker')
  const testId = `mixing-log-marker-${marker.id}`
  return (
    <li data-testid={testId} className="border-b border-line last:border-b-0">
      <LogRow
        at={marker.at}
        icon={Flag}
        onToggle={canEdit ? () => setIsOpen((open) => !open) : undefined}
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
      </LogRow>
      {isOpen && (
        <div className="flex items-center gap-1 pb-2">
          <div className="min-w-0 flex-1">
            <InlineTextForm
              label={t('timeline.locatorName')}
              initial={name}
              submitLabel={t('timeline.renameLocator')}
              onSubmit={async (next) => {
                await rename.mutateAsync({ id: marker.id, name: next })
                setIsOpen(false)
              }}
              testId={`${testId}-rename`}
            />
          </div>
          <HeaderIconButton
            label={t('timeline.removeLocator')}
            disabled={remove.isPending}
            onClick={() => remove.mutate(marker)}
            data-testid={`${testId}-remove`}
          >
            <Trash2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        </div>
      )}
    </li>
  )
}
