import { Activity, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MixingNotice } from '../../../components/MixingNotice'
import type { MeasurementState } from '../../measure/types'

/** A measurement running on this console, and a test routing an interrupted one left on it. */
export function MeasurementStateNotices({
  state,
}: {
  state: MeasurementState
}) {
  const { t, i18n } = useTranslation('mixing')
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(i18n.language, { timeStyle: 'short' })
  return (
    <>
      {state.running && (
        <MixingNotice icon={Activity} testId="room-measure-running">
          {t('rooms.measure.state.running', {
            time: time(state.running.since),
          })}
        </MixingNotice>
      )}
      {state.leftRouting && (
        <MixingNotice icon={Undo2} testId="room-measure-left-routing">
          {t('rooms.measure.state.leftRouting', {
            time: time(state.leftRouting.at),
          })}
        </MixingNotice>
      )}
    </>
  )
}
