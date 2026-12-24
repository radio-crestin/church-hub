import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FEEDBACK_UI_ATTRIBUTE } from '../utils/feedbackUi'

/** A picture is mostly ready sooner than this: a label would only flash by. */
const LABEL_AFTER_MS = 400

/** Holds the page's clicks while its picture is taken; it is never in it. */
export function CapturingOverlay() {
  const { t } = useTranslation()
  const [isLabelShown, setIsLabelShown] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setIsLabelShown(true), LABEL_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div
      {...{ [FEEDBACK_UI_ATTRIBUTE]: '' }}
      className="fixed inset-0 z-[2147483000] flex cursor-wait items-center justify-center"
    >
      {isLabelShown && (
        <span
          role="status"
          className="flex items-center gap-2 rounded-[10px] border border-line bg-panel px-4 py-2 text-sm text-fg shadow-popover"
        >
          <Loader2 strokeWidth={1.5} size={16} className="animate-spin" />
          {t('common:feedback.capturing')}
        </span>
      )}
    </div>
  )
}
