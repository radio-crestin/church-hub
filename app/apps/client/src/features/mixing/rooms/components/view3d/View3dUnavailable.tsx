import { Box } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface View3dUnavailableProps {
  failure: 'graphics' | 'load'
  onShowPlan: () => void
}

/** In place of the 3D view when it can't start: why, and the plan that shows the same room. */
export function View3dUnavailable({
  failure,
  onShowPlan,
}: View3dUnavailableProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      className="flex min-h-[12rem] flex-col items-center justify-center gap-3 rounded-lg border border-line bg-app p-6 text-center lg:min-h-[22rem] lg:flex-1"
      data-testid="room-3d-unavailable"
    >
      <Box aria-hidden strokeWidth={1.5} className="h-5 w-5 text-fg-hint" />
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-sm font-medium text-fg">
          {t('rooms.view3d.unavailable')}
        </p>
        <p className="text-sm text-fg-hint">
          {t(
            `rooms.view3d.${failure === 'graphics' ? 'noGraphics' : 'notLoaded'}`,
          )}
        </p>
      </div>
      <Button
        size="sm"
        variant="secondary"
        className="max-md:h-11"
        onClick={onShowPlan}
        data-testid="room-3d-show-plan"
      >
        {t('rooms.view3d.showPlan')}
      </Button>
    </div>
  )
}
