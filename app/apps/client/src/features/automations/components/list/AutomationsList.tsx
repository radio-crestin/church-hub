import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { AutomationGroup } from './AutomationGroup'
import { AutomationRow } from './AutomationRow'
import { AUTOMATION_TYPES } from '../../constants'
import { useAppAutostartItem } from '../../hooks/useAppAutostartItem'
import { usePauseAutomations } from '../../hooks/usePauseAutomations'
import { useSentences } from '../../hooks/useSentences'
import type { AutomationsState, AutomationType } from '../../types'

/** Groups shown while empty too, to whoever may see them: their hint says what they are for. */
const SEEN_BY: Partial<Record<AutomationType, string>> = {
  mixer: 'mixing.view',
  presentations: 'programs.view',
}

/** Everything Church Hub does by itself, group by group. */
export function AutomationsList({ state }: { state: AutomationsState }) {
  const { t } = useTranslation('automations')
  const { hasPermission } = usePermissions()
  const sentences = useSentences()
  const autostart = useAppAutostartItem()
  const pause = usePauseAutomations()
  const items = autostart.item ? [...state.items, autostart.item] : state.items

  return (
    <div className="flex flex-col gap-4">
      {AUTOMATION_TYPES.map((type) => {
        const ofType = items.filter((item) => item.type === type)
        const seenBy = SEEN_BY[type]
        if (ofType.length === 0 && !(seenBy && hasPermission(seenBy))) {
          return null
        }
        return (
          <AutomationGroup
            key={type}
            type={type}
            count={ofType.length}
            paused={state.paused.includes(type)}
            onResume={
              state.canPause.includes(type)
                ? () => pause.mutate({ types: [type], paused: false })
                : undefined
            }
          >
            {ofType.length === 0 ? (
              <p className="px-4 py-4 text-sm text-fg-hint">
                {t(`empty.${type}`)}
              </p>
            ) : (
              <ul>
                {ofType.map((item) => (
                  <AutomationRow
                    key={item.key}
                    item={item}
                    context={sentences(
                      item.what.kind === 'mixer'
                        ? item.what.automation.mixer
                        : null,
                    )}
                    onSwitch={
                      item === autostart.item ? autostart.change : undefined
                    }
                  />
                ))}
              </ul>
            )}
          </AutomationGroup>
        )
      })}
    </div>
  )
}
