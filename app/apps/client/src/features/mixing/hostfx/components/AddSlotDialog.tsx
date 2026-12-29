import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { AddSlotForm } from './AddSlotForm'
import { HostFxDialog } from './HostFxDialog'
import { PlanReview } from './PlanReview'
import type { StripTarget } from '../../types'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { useHostFxPlan } from '../hooks/useHostFxPlan'
import { useMixerFamily } from '../hooks/useMixerFamily'
import type { AppliedSlot, HostFxRequest, SlotRouting } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'
import { requestOfForm } from '../utils/requestOfForm'
import { routeText } from '../utils/routeText'
import { defaultSlotForm, type SlotForm } from '../utils/slotForm'
import { slotIdFor } from '../utils/slotIdFor'
import { usedChannels } from '../utils/usedChannels'

interface AddSlotDialogProps {
  /** The slots there are: a new one never takes over one, and comes back where none does. */
  slots: SlotRouting[]
  /** The strip it was asked from: the form starts on it. */
  strip?: StripTarget
  onClose: () => void
  /** The slot is on the console: its id, to add effects to it next. */
  onAdded: (slotId: string) => void
}

/**
 * "Add slot": what feeds it and where it comes back, then exactly what
 * changes on the console (and a USB channel to pick when none is free),
 * applied only when the operator says so, as one change set Undo puts back.
 */
export function AddSlotDialog({
  slots,
  strip,
  onClose,
  onAdded,
}: AddSlotDialogProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const family = useMixerFamily()
  const [form, setForm] = useState<SlotForm>(() =>
    defaultSlotForm(family, usedChannels(slots), strip),
  )
  const [reviewing, setReviewing] = useState(false)
  const [partial, setPartial] = useState<AppliedSlot | null>(null)
  const name = form.name.trim() || t(`hostFx.add.namePlaceholder.${form.kind}`)
  const slotId = slotIdFor(
    name,
    slots.map((s) => s.slotId),
  )
  const base: HostFxRequest = requestOfForm({ ...form, name })
  const plan = useHostFxPlan(base, slotId, reviewing)
  const apply = useHostFxAction<object, AppliedSlot>('host_fx_routing_apply')
  const error = plan.error ?? apply.error

  const run = () =>
    apply.mutate(
      { ...plan.request, slotId },
      {
        onSuccess: (applied) => {
          if (!applied.complete) return setPartial(applied)
          showToast(t('hostFx.add.done', { name: applied.name }), 'success')
          onAdded(applied.slotId)
        },
      },
    )

  const blocked =
    !plan.data ||
    plan.data.conflicts.length > 0 ||
    Boolean(plan.data.needsChoice) ||
    Boolean(plan.data.needsReturnChoice)

  return (
    <HostFxDialog
      title={partial ? t('hostFx.add.partialTitle') : t('hostFx.add.title')}
      description={
        reviewing
          ? routeText(base, t, plan.data?.engine)
          : t('hostFx.add.description')
      }
      onClose={onClose}
      testId="hostfx-add-dialog"
      footer={
        partial ? (
          <Button
            onClick={() => onAdded(partial.slotId)}
            className="max-sm:h-11"
          >
            {t('hostFx.close')}
          </Button>
        ) : reviewing ? (
          <>
            <Button
              variant="ghost"
              className="mr-auto max-sm:h-11"
              disabled={apply.isPending}
              onClick={() => {
                setReviewing(false)
                apply.reset()
              }}
            >
              {t('hostFx.back')}
            </Button>
            <Button
              disabled={blocked || apply.isPending}
              onClick={run}
              data-testid="hostfx-add-apply"
              className="max-sm:h-11"
            >
              {t('hostFx.add.apply')}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} className="max-sm:h-11">
              {t('hostFx.cancel')}
            </Button>
            <Button
              onClick={() => setReviewing(true)}
              data-testid="hostfx-add-review"
              className="max-sm:h-11"
            >
              {t('hostFx.add.review')}
            </Button>
          </>
        )
      }
    >
      {error && (
        <p
          role="alert"
          className="mb-4 text-sm text-fg"
          data-testid="hostfx-add-error"
        >
          {hostFxErrorText(error, t)}
        </p>
      )}
      {partial ? (
        <p className="text-sm text-fg-label">{t('hostFx.add.partial')}</p>
      ) : reviewing ? (
        plan.data ? (
          <PlanReview
            plan={plan.data}
            chosen={plan.choice}
            onChoose={plan.choose}
          />
        ) : (
          !error && (
            <p className="text-sm text-fg-hint">{t('hostFx.reading')}</p>
          )
        )
      ) : (
        <AddSlotForm
          form={form}
          family={family}
          onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
        />
      )}
    </HostFxDialog>
  )
}
