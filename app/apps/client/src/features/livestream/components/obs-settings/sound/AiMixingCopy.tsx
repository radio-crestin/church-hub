import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PlanText } from '~/features/mixing/types'
import { planText } from '~/features/mixing/utils/planText'

interface AiMixingCopyProps {
  /** Unix ms. */
  at: number
  left: PlanText[]
}

/** That AI Mixing's virtual mixer was copied here, once, and what of it wasn't or works another way. */
export function AiMixingCopy({ at, left }: AiMixingCopyProps) {
  const { t, i18n } = useTranslation('livestream')
  const { t: tMixing } = useTranslation('mixing')
  const when = new Date(at).toLocaleDateString(i18n.language, {
    dateStyle: 'long',
  })
  return (
    <div
      className="mt-4 border-t border-line pt-3 text-sm text-fg-label"
      data-testid="ai-mixing-copy"
    >
      <p>{t('obsSettings.sound.broughtOver', { when })}</p>
      {left.length > 0 && (
        <details className="group mt-1" data-testid="ai-mixing-copy-left">
          <summary className="-ml-1 flex min-h-8 w-fit cursor-pointer list-none items-center gap-1 rounded-lg px-1 font-medium hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11 [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4 group-open:rotate-90"
            />
            {t('obsSettings.sound.left')}
          </summary>
          <ul className="flex list-disc flex-col gap-1.5 py-1 pl-6 marker:text-fg-hint">
            {left.map((said) => {
              const line = planText(said, tMixing)
              return <li key={line}>{line}</li>
            })}
          </ul>
        </details>
      )}
      <Link
        to="/mixing"
        search={{ view: 'stream', place: 'broadcast' }}
        className="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-lg bg-field px-3 py-2 font-medium text-fg hover:bg-hover"
        data-testid="obs-sound-open-mix"
      >
        {t('obsSettings.sound.open')}
        <ChevronRight className="h-4 w-4 text-fg-label" strokeWidth={1.5} />
      </Link>
    </div>
  )
}
