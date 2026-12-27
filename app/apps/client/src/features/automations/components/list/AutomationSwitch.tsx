import { useTranslation } from 'react-i18next'

import { Switch } from '~/ui/switch/Switch'
import { useSwitchAutomation } from '../../hooks/useSwitchAutomation'
import type { AutomationItem } from '../../types'

interface AutomationSwitchProps {
  item: AutomationItem
  /** The sentence it turns on or off, for a screen reader. */
  sentence: string
  /** Turned on or off somewhere else than on the server: by the desktop app. */
  onChange?: (enabled: boolean) => void
}

/** Turns an automation on or off; it moves at once, and back if refused. */
export function AutomationSwitch({
  item: { key, enabled, canChange },
  sentence,
  onChange,
}: AutomationSwitchProps) {
  const { t } = useTranslation('automations')
  const { mutate, isPending, variables } = useSwitchAutomation()
  return (
    <Switch
      checked={isPending ? variables.enabled : enabled}
      disabled={!canChange || isPending}
      onCheckedChange={(on) =>
        onChange ? onChange(on) : mutate({ key, enabled: on })
      }
      aria-label={t('row.switch', { sentence })}
      data-testid={`automation-switch-${key}`}
    />
  )
}
