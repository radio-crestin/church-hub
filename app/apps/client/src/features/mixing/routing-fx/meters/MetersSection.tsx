import { Gauge } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { EmptyState } from '~/ui/page'
import { ConsoleMeter } from './ConsoleMeter'
import { consoleMeterGroups } from './consoleMeterGroups'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterWatch } from '../../meters/hooks/useMeterWatch'

/**
 * Every level the console measures beyond its strips: its sockets and USB
 * returns, the effects, every output, the DCAs and the automixer. The
 * console streams them only while this section is on screen (CH-259).
 */
export function MetersSection() {
  const { t } = useTranslation('mixing')
  const { status } = useMixingConsole()
  const hasMeters = status?.console?.kind === 'xair'
  useMeterWatch(['console'], null, hasMeters)

  if (!hasMeters) {
    return (
      <EmptyState
        icon={Gauge}
        title={t('routingFx.meters.none')}
        panel
        testId="mixing-console-meters-none"
      />
    )
  }
  return (
    <div data-testid="mixing-console-meters" className="flex flex-col gap-4">
      {consoleMeterGroups(t).map((group) => {
        const title = t(`routingFx.meters.groups.${group.key}.title`)
        return (
          <SettingsSection
            key={group.key}
            title={title}
            description={t(`routingFx.meters.groups.${group.key}.description`)}
            testId={`mixing-console-meters-${group.key}`}
          >
            <ul
              aria-label={title}
              className="mt-3 flex flex-wrap gap-x-2 gap-y-3"
            >
              {group.meters.map((meter) => (
                <ConsoleMeter
                  key={meter.id}
                  meter={meter}
                  name={`${title} ${meter.label}`}
                />
              ))}
            </ul>
          </SettingsSection>
        )
      })}
    </div>
  )
}
