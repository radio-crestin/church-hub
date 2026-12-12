import { ListChecks } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { SelectAllCheckbox } from './SelectAllCheckbox'
import { WebhookEventOption } from './WebhookEventOption'
import { useWebhookEventGroups } from '../hooks/useWebhookEventGroups'

/** `song` of `song.shown`: each kind's events start a row of their own. */
const kindOf = (name: string | undefined) => name?.split('.')[0]

interface WebhookEventsChecklistProps {
  selected: string[]
  onChange: (selected: string[]) => void
}

/** The events a webhook receives, in the server's groups, each with "All". */
export function WebhookEventsChecklist({
  selected,
  onChange,
}: WebhookEventsChecklistProps) {
  const { t } = useTranslation('webhooks')
  const { data: groups = [] } = useWebhookEventGroups()
  const toggle = (name: string, checked: boolean) =>
    onChange(checked ? [...selected, name] : selected.filter((n) => n !== name))

  return (
    <SettingsSection
      title={t('form.events.title')}
      description={t('form.events.description')}
      icon={ListChecks}
      testId="webhook-events"
      actions={
        <SelectAllCheckbox
          label={t('form.events.all')}
          events={groups.flatMap((group) => group.events)}
          selected={selected}
          onChange={onChange}
          testId="webhook-events-all"
        />
      }
    >
      <div className="space-y-4">
        {groups.map((group) => (
          <fieldset key={group.id} data-group={group.id}>
            <legend className="sr-only">
              {t(`groups.${group.id}`, { defaultValue: group.id })}
            </legend>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-1">
              <span className="text-sm font-medium text-fg" aria-hidden>
                {t(`groups.${group.id}`, { defaultValue: group.id })}
              </span>
              <SelectAllCheckbox
                label={t('form.events.allInGroup')}
                ariaLabel={t('form.events.allInGroupLabel', {
                  group: t(`groups.${group.id}`, { defaultValue: group.id }),
                })}
                events={group.events}
                selected={selected}
                onChange={onChange}
              />
            </div>
            <div className="mt-1 grid gap-x-4 sm:grid-cols-3">
              {group.events.map((name, index) => (
                <WebhookEventOption
                  key={name}
                  name={name}
                  startsRow={kindOf(name) !== kindOf(group.events[index - 1])}
                  checked={selected.includes(name)}
                  onCheckedChange={(checked) => toggle(name, checked)}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </SettingsSection>
  )
}
