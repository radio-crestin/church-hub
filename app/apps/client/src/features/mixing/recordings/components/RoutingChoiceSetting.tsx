import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ToolError } from './ToolError'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { RecordingPrefs } from '../types'
import { formatDateTime } from '../utils/formatDateTime'

interface RoutingChoiceSettingProps {
  prefs: RecordingPrefs | null
  canControl: boolean
}

/** The USB routing choice remembered for the console (X Air), and "Ask again next time". */
export function RoutingChoiceSetting({
  prefs,
  canControl,
}: RoutingChoiceSettingProps) {
  const { t, i18n } = useTranslation('mixing')
  const forget = useRecordingAction<{ forget: boolean }>('recording_settings')
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-fg">
        {t('recordings.settings.routingChoice')}
      </h3>
      {prefs ? (
        <>
          <p className="text-sm text-fg-hint">
            {t('recordings.settings.decided', {
              date: formatDateTime(prefs.decidedAt, i18n.language),
            })}{' '}
            {t('recordings.settings.approvedCount', {
              count: prefs.approved.length,
            })}{' '}
            {t('recordings.settings.declinedCount', {
              count: prefs.declined.length,
            })}
          </p>
          {prefs.approved.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm text-fg-body">
              {prefs.approved.map((approval) => (
                <li key={approval.id}>
                  {approval.before}
                  <span className="text-fg-hint"> → </span>
                  {approval.after}
                </li>
              ))}
            </ul>
          )}
          {canControl && (
            <Button
              size="sm"
              variant="secondary"
              disabled={forget.isPending}
              onClick={() => forget.mutate({ forget: true })}
              className="self-start max-md:h-11"
            >
              {t('recordings.settings.askAgain')}
            </Button>
          )}
        </>
      ) : (
        <p className="text-sm text-fg-hint">
          {t('recordings.settings.noChoice')}
        </p>
      )}
      <ToolError error={forget.error} />
    </div>
  )
}
