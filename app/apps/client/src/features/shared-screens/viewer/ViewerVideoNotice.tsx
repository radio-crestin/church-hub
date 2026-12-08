import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { WatchVideoBlock } from './watchVideoSource'

/**
 * Why the screen's shared video doesn't play here, over what the screen
 * showed before it: a small card at the bottom, never over the text.
 */
export function ViewerVideoNotice({
  block,
}: {
  block: Exclude<WatchVideoBlock, null>
}) {
  const { t } = useTranslation('publicApp')
  return (
    <div
      role="status"
      data-testid="shared-screen-video-notice"
      data-block={block}
      className="fixed inset-x-0 bottom-0 z-10 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-none"
    >
      <span className="flex max-w-md items-start gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-fg shadow-popover">
        <Info size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" />
        {t(`watch.video.${block}`)}
      </span>
    </div>
  )
}
