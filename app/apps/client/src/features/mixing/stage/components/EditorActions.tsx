import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface EditorActionsProps {
  canEdit: boolean
  canSave: boolean
  saving: boolean
  /** Left out for a new item: nothing to remove yet. */
  onRemove?: () => void
  onCancel: () => void
  testId: string
}

/** Remove on the left, Cancel and Save on the right: 44px tall on a phone. */
export function EditorActions({
  canEdit,
  canSave,
  saving,
  onRemove,
  onCancel,
  testId,
}: EditorActionsProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      {onRemove && (
        <Button
          type="button"
          variant="ghost"
          className="h-11 md:h-9"
          disabled={!canEdit || saving}
          onClick={onRemove}
          data-testid={`${testId}-remove`}
        >
          {t('stage.remove')}
        </Button>
      )}
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          className="h-11 md:h-9"
          onClick={onCancel}
          data-testid={`${testId}-cancel`}
        >
          {t('stage.cancel')}
        </Button>
        <Button
          type="submit"
          className="h-11 md:h-9"
          disabled={!canEdit || !canSave || saving}
          data-testid={`${testId}-save`}
        >
          {t('stage.save')}
        </Button>
      </div>
    </div>
  )
}
