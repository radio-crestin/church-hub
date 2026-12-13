import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'

interface ConfirmDeleteProps {
  deleting: boolean
  onDelete: () => void
  /** `<testId>` on the trash button, `<testId>-confirm` on the one that deletes. */
  testId: string
}

/**
 * A link's delete: a quiet trash button that asks once, in place, before
 * the link stops working for everyone who has it.
 */
export function ConfirmDelete({
  deleting,
  onDelete,
  testId,
}: ConfirmDeleteProps) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setAsking(true)}
        aria-label={t('settings:sections.screens.share.delete')}
        title={t('settings:sections.screens.share.delete')}
        data-testid={testId}
        className="max-sm:size-11"
      >
        <Trash2 size={14} strokeWidth={1.75} />
      </Button>
    )
  }

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setAsking(false)}
        className="max-sm:h-11"
      >
        {t('common:buttons.cancel')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onDelete}
        disabled={deleting}
        data-testid={`${testId}-confirm`}
        autoFocus
        className="max-sm:h-11"
      >
        {t('settings:sections.screens.share.delete')}
      </Button>
    </div>
  )
}
