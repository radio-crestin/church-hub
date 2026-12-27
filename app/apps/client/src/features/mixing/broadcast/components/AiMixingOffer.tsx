import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import type { PlanText } from '../../types'
import { planText } from '../../utils/planText'
import { useBroadcastAction } from '../hooks/useBroadcastAction'

/** AI Mixing's setup, to copy into the empty virtual mixer; `why`: what keeps it from being copied now. */
export function AiMixingOffer({ why }: { why: PlanText | null }) {
  const { t } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  const copy = useBroadcastAction<object>('broadcast_ai_mixing_copy')
  if (!hasPermission('mixing.setup')) return null
  return (
    <section
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-line bg-panel px-4 py-3"
      data-testid="ai-mixing-offer"
    >
      <div className="min-w-0 max-w-3xl flex-1 basis-72 text-sm">
        <h2 className="font-semibold text-fg">
          {t('broadcast.aiMixing.offer.title')}
        </h2>
        <p className="mt-0.5 text-fg-label">
          {t('broadcast.aiMixing.offer.hint')}
        </p>
        {why && (
          <p
            id="ai-mixing-offer-why"
            className="mt-1 text-warning"
            data-testid="ai-mixing-offer-why"
          >
            {planText(why, t)}
          </p>
        )}
      </div>
      <Button
        variant="primary"
        disabled={why !== null || copy.isPending}
        aria-describedby={why ? 'ai-mixing-offer-why' : undefined}
        onClick={() => copy.run({})}
        data-testid="ai-mixing-offer-copy"
      >
        {copy.isPending && (
          <Loader2
            strokeWidth={1.5}
            aria-hidden="true"
            className="mr-2 h-4 w-4 animate-spin"
          />
        )}
        {t('broadcast.aiMixing.offer.action')}
      </Button>
    </section>
  )
}
