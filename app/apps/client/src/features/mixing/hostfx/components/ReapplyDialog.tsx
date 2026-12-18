import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { HostFxDialog } from './HostFxDialog'
import { PlanReview } from './PlanReview'
import { planText } from '../../utils/planText'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { useHostFxPlan } from '../hooks/useHostFxPlan'
import type { AppliedSlot, SlotRouting } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'
import { routeText } from '../utils/routeText'

interface ReapplyDialogProps {
  slot: SlotRouting
  onClose: () => void
}

/**
 * Puts back a routing the console lost (a scene load, a restart): planned
 * again on the console as it is now, the changes shown, applied as one
 * change set. What the slot first overwrote stays saved for its removal.
 */
export function ReapplyDialog({ slot, onClose }: ReapplyDialogProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const plan = useHostFxPlan(slot.request, slot.slotId, true)
  const apply = useHostFxAction<object, AppliedSlot>('host_fx_routing_apply')
  const error = plan.error ?? apply.error
  const blocked =
    !plan.data ||
    plan.data.conflicts.length > 0 ||
    Boolean(plan.data.needsChoice) ||
    Boolean(plan.data.needsReturnChoice)

  const run = () =>
    apply.mutate(
      { ...plan.request, slotId: slot.slotId },
      {
        onSuccess: (applied) => {
          showToast(
            applied.complete
              ? t('hostFx.reapply.done', { name: slot.name })
              : t('hostFx.add.partial'),
            applied.complete ? 'success' : 'error',
          )
          onClose()
        },
      },
    )

  return (
    <HostFxDialog
      title={t('hostFx.reapply.title', { name: slot.name })}
      description={routeText(slot.request, t, plan.data?.engine ?? slot.engine)}
      onClose={onClose}
      testId="hostfx-reapply-dialog"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} className="max-sm:h-11">
            {t('hostFx.cancel')}
          </Button>
          <Button
            disabled={blocked || apply.isPending}
            onClick={run}
            data-testid="hostfx-reapply-apply"
            className="max-sm:h-11"
          >
            {t('hostFx.reapply.apply')}
          </Button>
        </>
      }
    >
      {slot.problems.length > 0 && (
        <ul className="mb-4 space-y-1 text-sm text-fg-label">
          {slot.problems
            .map((line) => planText(line, t))
            .map((text) => (
              <li key={text}>{text}</li>
            ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mb-4 text-sm text-fg">
          {hostFxErrorText(error, t)}
        </p>
      )}
      {plan.data ? (
        <PlanReview
          plan={plan.data}
          chosen={plan.choice}
          onChoose={plan.choose}
        />
      ) : (
        !error && <p className="text-sm text-fg-hint">{t('hostFx.reading')}</p>
      )}
    </HostFxDialog>
  )
}
