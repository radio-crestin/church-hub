import { Camera, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useEscapeKey } from '../hooks/useEscapeKey'
import { canCaptureDisplay } from '../utils/captureDisplay'
import { FEEDBACK_UI_ATTRIBUTE } from '../utils/feedbackUi'

interface RoamingBarProps {
  onTake: () => void
  onCaptureDisplay: () => void
  onCancel: () => void
}

/**
 * A small bar floating over the app while the user retakes the screenshot.
 * The app stays usable underneath: "Take screenshot" photographs the page
 * shown then, "Other screen" opens the system picker for any screen or
 * window. The bar never appears in the screenshot itself.
 */
export function RoamingBar({
  onTake,
  onCaptureDisplay,
  onCancel,
}: RoamingBarProps) {
  const { t } = useTranslation()
  useEscapeKey(onCancel)
  return (
    <div
      {...{ [FEEDBACK_UI_ATTRIBUTE]: '' }}
      data-testid="feedback-roaming"
      className="fixed z-[2147483000] left-1/2 -translate-x-1/2 bottom-4 w-[calc(100%-2rem)] max-w-2xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-xl border border-line bg-panel text-fg shadow-popover p-3"
    >
      <p className="flex items-center gap-2 text-sm flex-1">
        <Camera
          strokeWidth={1.5}
          size={16}
          className="flex-shrink-0 text-fg-label"
        />
        {t('common:feedback.roamingHint')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          data-testid="feedback-take"
          onClick={onTake}
          className="flex-1 sm:flex-none"
        >
          {t('common:feedback.takeScreenshot')}
        </Button>
        {canCaptureDisplay() && (
          <Button
            type="button"
            data-testid="feedback-capture-display"
            onClick={onCaptureDisplay}
            variant="secondary"
            className="flex-1 sm:flex-none"
          >
            <Monitor strokeWidth={1.5} size={16} />
            {t('common:feedback.otherScreen')}
          </Button>
        )}
        <Button
          type="button"
          data-testid="feedback-roaming-cancel"
          onClick={onCancel}
          variant="secondary"
          className="flex-1 sm:flex-none"
        >
          {t('common:buttons.cancel')}
        </Button>
      </div>
    </div>
  )
}
