import { useTranslation } from 'react-i18next'

import { HostFxNotice } from './HostFxNotice'
import { RoutingChanges } from './RoutingChanges'
import { UsbChoice } from './UsbChoice'
import { planText } from '../../utils/planText'
import type { HostFxPlan } from '../types'

interface PlanReviewProps {
  plan: HostFxPlan
  /** Plan again with the USB send or return pair the person picked. */
  onChoose: (choice: { usbSend?: number; usbReturn?: number }) => void
  chosen: { usbSend?: number; usbReturn?: number }
}

/**
 * A plan before it is applied: the USB channel to pick when none is free,
 * the channels in use it lands on, then every value that changes, in words.
 */
export function PlanReview({ plan, onChoose, chosen }: PlanReviewProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="space-y-4">
      {plan.needsChoice && (
        <UsbChoice
          question={t('hostFx.add.needsChoice')}
          options={plan.needsChoice.map((c) => ({
            usb: c.usb,
            label: t('hostFx.route.usb', { list: c.usb }),
            carries: c.carries,
            detail: c.loses.length
              ? t('hostFx.add.loses', {
                  list: c.loses.map((l) => planText(l, t)).join(', '),
                })
              : undefined,
          }))}
          value={chosen.usbSend}
          onChange={(usbSend) => onChoose({ ...chosen, usbSend })}
          testId="hostfx-usb-send-choice"
        />
      )}
      {plan.needsReturnChoice && (
        <UsbChoice
          question={t('hostFx.add.needsReturnChoice')}
          options={plan.needsReturnChoice.map((c) => ({
            usb: c.usb,
            label: t('hostFx.route.usb', { list: `${c.usb}–${c.usb + 1}` }),
            carries: planText(c.carries, t),
          }))}
          value={chosen.usbReturn}
          onChange={(usbReturn) => onChoose({ ...chosen, usbReturn })}
          testId="hostfx-usb-return-choice"
        />
      )}
      {plan.occupied.length > 0 && (
        <HostFxNotice testId="hostfx-routing-occupied">
          <p className="font-medium text-fg">{t('hostFx.add.occupied')}</p>
          {plan.occupied
            .map((line) => planText(line, t))
            .map((text) => (
              <p key={text}>{text}</p>
            ))}
        </HostFxNotice>
      )}
      {!plan.needsChoice && !plan.needsReturnChoice && (
        <RoutingChanges
          changes={plan.changes}
          notes={plan.notes}
          warnings={plan.warnings}
          conflicts={plan.conflicts}
        />
      )}
    </div>
  )
}
