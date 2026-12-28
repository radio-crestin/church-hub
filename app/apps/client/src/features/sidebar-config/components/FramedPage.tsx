import { ExternalLink } from 'lucide-react'

import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { PageHeader } from '~/ui/page'
import type { CustomPageMenuItem } from '../types'
import { FRAME_ALLOW } from '../utils/frameAllow'
import { frameSandbox } from '../utils/frameSandbox'
import { transformToEmbedUrl } from '../utils/transformEmbedUrl'

interface FramedPageProps {
  page: CustomPageMenuItem
  /** The button that opens the site outside the app. */
  openLabel: string
  onOpen: () => void
}

/** A custom page's site inside the app, with a way to open it outside. */
export function FramedPage({ page, openLabel, onOpen }: FramedPageProps) {
  return (
    <div className="flex h-full min-h-[24rem] flex-col gap-3">
      <PageHeader
        title={page.title}
        actions={
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex h-8 touch:h-11 items-center gap-2 rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
            <span className={PHONE_BAR_LABEL}>{openLabel}</span>
          </button>
        }
      />
      <iframe
        src={transformToEmbedUrl(page.url)}
        title={page.title}
        // A site paints on a browser page's canvas (white) as in a tab of
        // its own; the app's dark theme behind it would hide its text.
        className="min-h-0 w-full flex-1 rounded-xl border border-line bg-[Canvas] [color-scheme:light]"
        sandbox={frameSandbox(page.url)}
        allow={FRAME_ALLOW}
      />
    </div>
  )
}
