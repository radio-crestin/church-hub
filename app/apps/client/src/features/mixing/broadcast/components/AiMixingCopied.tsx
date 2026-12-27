import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { PlanText } from '../../types'
import { planText } from '../../utils/planText'

interface AiMixingCopiedProps {
  /** Unix ms. */
  at: number
  left: PlanText[]
}

/** That AI Mixing's virtual mixer was copied here, what of it wasn't or works another way, and what comes next. */
export function AiMixingCopied({ at, left }: AiMixingCopiedProps) {
  const { t, i18n } = useTranslation('mixing')
  const when = new Date(at).toLocaleDateString(i18n.language, {
    dateStyle: 'long',
  })
  return (
    <section
      className="flex flex-col gap-1 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-fg-label"
      data-testid="ai-mixing-copied"
    >
      <p className="max-w-3xl">{t('broadcast.aiMixing.copied', { when })}</p>
      {left.length > 0 && (
        <details className="group" data-testid="ai-mixing-copied-left">
          <summary className="-ml-1 flex min-h-8 w-fit cursor-pointer list-none items-center gap-1 rounded-lg px-1 font-medium hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11 [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4 group-open:rotate-90"
            />
            {t('broadcast.aiMixing.left')}
          </summary>
          <ul className="flex max-w-3xl list-disc flex-col gap-1.5 py-1 pl-6 marker:text-fg-hint">
            {left.map((said) => {
              const line = planText(said, t)
              return <li key={line}>{line}</li>
            })}
          </ul>
        </details>
      )}
      <Link
        to="/settings/livestream/obs"
        className="-ml-1 flex min-h-8 w-fit items-center gap-1 rounded-lg px-1 font-medium text-fg hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
        data-testid="ai-mixing-copied-next"
      >
        {t('broadcast.aiMixing.next')}
        <ChevronRight
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-4 w-4"
        />
      </Link>
    </section>
  )
}
