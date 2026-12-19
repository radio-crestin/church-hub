import { Ruler } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

/** In place of the plan while the room has no size: what it needs, and the way to give it. */
export function NoFloor({
  onEditRoom,
  canSetup,
}: {
  onEditRoom: () => void
  canSetup: boolean
}) {
  const { t } = useTranslation('mixing')
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
      data-testid="room-plan-empty"
    >
      <Ruler aria-hidden strokeWidth={1.5} className="h-5 w-5 text-fg-hint" />
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-sm font-medium text-fg">{t('rooms.plan.noSize')}</p>
        <p className="text-sm text-fg-hint">{t('rooms.plan.noSizeHint')}</p>
      </div>
      {canSetup && (
        <Button size="sm" className="max-md:h-11" onClick={onEditRoom}>
          {t('rooms.plan.setSize')}
        </Button>
      )}
    </div>
  )
}
