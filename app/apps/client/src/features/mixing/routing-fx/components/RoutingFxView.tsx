import { useNavigate, useSearch } from '@tanstack/react-router'
import { Unplug } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  SettingsNavItem,
  SettingsShell,
  SettingsSubpage,
} from '~/features/settings'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { BackButton } from '~/ui/button'
import { EmptyState, PageShellContext } from '~/ui/page'
import { ROUTING_FX_PARTS } from './routingFxParts'
import { ROUTING_FX_SECTIONS } from './routingFxSections'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { MixerTag } from '../../mixers/components/MixerTag'

/**
 * Routing & FX: what the console does beyond its strips (in and out
 * routing, the effects rack, its own snapshots, meters, preferences), each a
 * section of its own in Settings' look. Everything here is on the console,
 * which its mixer tag says once, in the open section's header, with the
 * console's name (CH-324). On a phone it is
 * master-detail, like Setup.
 */
export function RoutingFxView() {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { part } = useSearch({ from: '/mixing/' })
  const { isConnected, status } = useMixingConsole()
  const isWide = useMediaQuery('(min-width: 768px)')
  const open = part ?? ROUTING_FX_PARTS[0]
  const { Panel } = ROUTING_FX_SECTIONS[open]
  const consoleTag = (
    <MixerTag kind="console" name={status?.console?.name} showName />
  )
  // A phone's section is a page of its own: its top bar has the way back.
  const shell = isWide
    ? null
    : {
        back: (
          <BackButton
            destination={t('sidebar:mixingViews.console')}
            onClick={() =>
              navigate({ to: '/mixing', search: { view: 'console' } })
            }
            testId="mixing-routing-fx-back"
          />
        ),
      }

  return (
    <SettingsShell
      title={t('sidebar:mixingViews.console')}
      titleAs="h2"
      rail={
        <nav aria-label={t('routingFx.label')} className="space-y-0.5 pt-1">
          {ROUTING_FX_PARTS.map((key) => (
            <SettingsNavItem
              key={key}
              icon={ROUTING_FX_SECTIONS[key].icon}
              label={t(`routingFx.sections.${key}`)}
              to="/mixing"
              search={{ view: 'console', part: key }}
              active={key === (part ?? (isWide ? open : undefined))}
              testId={`mixing-routing-fx-section-${key}`}
            />
          ))}
        </nav>
      }
      showsRail={!part}
      className="min-h-0 flex-1"
      railLabel={t('routingFx.label')}
      testId="mixing-routing-fx"
    >
      <PageShellContext.Provider value={shell}>
        <SettingsSubpage
          title={t(`routingFx.sections.${open}`)}
          meta={!isWide && consoleTag}
          actions={isWide && consoleTag}
          testId={`mixing-routing-fx-${open}`}
        >
          {isConnected ? (
            <Panel />
          ) : (
            <EmptyState
              icon={Unplug}
              title={t('routingFx.offline')}
              panel
              testId="mixing-routing-fx-offline"
            />
          )}
        </SettingsSubpage>
      </PageShellContext.Provider>
    </SettingsShell>
  )
}
