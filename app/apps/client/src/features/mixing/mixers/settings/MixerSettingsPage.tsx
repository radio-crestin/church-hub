import { Navigate, useNavigate } from '@tanstack/react-router'
import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { BackupComparison } from './BackupComparison'
import { DemoBadge } from './DemoBadge'
import { MixerNameSection } from './MixerNameSection'
import { RemoveMixerSection } from './RemoveMixerSection'
import { VirtualMixerSettingsPage } from './VirtualMixerSettingsPage'
import { MixingNotice } from '../../components/MixingNotice'
import { SceneList } from '../../components/scenes/SceneList'
import { SoloLoopCard } from '../../components/setup/SoloLoopCard'
import { useConsoleConnection } from '../../hooks/useConsoleConnection'
import { MixComparisonProvider } from '../../hooks/useMixComparison'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useSavedConsoleActions } from '../../hooks/useSavedConsoleActions'
import { useSavedConsoles } from '../../hooks/useSavedConsoles'
import { PreferencesSection } from '../../routing-fx/preferences/PreferencesSection'
import { RoutingSection } from '../../routing-fx/routing/RoutingSection'
import { useMixers } from '../hooks/useMixers'

/** Settings › Mixing › Devices › one: its connection, name, headphones, backups, what its outs carry and own preferences, and taking it off the list. */
export function MixerSettingsPage({
  mixerId: asked,
}: {
  /** Its id, or `connected`: the console in use. */
  mixerId: string
}) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { status, canSetup } = useMixingConsole()
  const { data } = useSavedConsoles()
  const { connect } = useSavedConsoleActions()
  const { disconnect } = useConsoleConnection()
  const { data: mixers } = useMixers()
  const mixerId =
    asked === 'connected'
      ? data?.consoles.find((mixer) => mixer.active)?.id
      : asked
  const virtual = mixers?.find(
    (mixer) => mixer.kind === 'virtual' && mixer.id === mixerId,
  )
  const saved = data?.consoles.find((mixer) => mixer.id === mixerId)
  if (virtual) return <VirtualMixerSettingsPage mixer={virtual} />
  if (!data || !mixers) return null
  if (!mixerId) return <Navigate to="/settings/mixing/devices" replace />
  if (!saved) {
    return (
      <SettingsSubpage title={t('settingsPages.rail.devices')}>
        <EmptyState
          icon={SlidersHorizontal}
          title={t('mixersPage.gone')}
          panel
          testId="mixer-gone"
        />
      </SettingsSubpage>
    )
  }

  const isConnected = saved.active && status?.state === 'connected'
  const traits = isConnected ? status?.traits : null
  const isDemo = saved.kind === 'practice'
  const firmware = saved.active && status?.console?.firmware

  return (
    <SettingsSubpage
      title={saved.name}
      meta={isDemo && <DemoBadge />}
      testId="mixing-settings-mixer"
    >
      {!canSetup && (
        <MixingNotice testId="mixing-setup-locked">
          {t('notice.setupLocked')}
        </MixingNotice>
      )}
      <SettingsSection
        title={t('mixersPage.connection')}
        testId="mixer-connection"
        description={
          <>
            {isDemo ? t('mixersPage.demoPlace') : `${saved.host}:${saved.port}`}
            {firmware &&
              ` · ${t('setup.current.firmware', { version: firmware })}`}
            {' · '}
            {saved.active && status
              ? t(`state.${status.state}`)
              : t('mixersPage.notInUse')}
            {isConnected && status?.noLevels && (
              <span className="mt-1 block text-warning">
                {t('notice.noLevels')}
              </span>
            )}
            {saved.active && status?.error && (
              <span className="mt-1 block">
                {t(`setup.errors.${status.error}`)}
              </span>
            )}
          </>
        }
        actions={
          canSetup && (
            <Button
              variant={saved.active ? 'secondary' : 'primary'}
              size="sm"
              disabled={connect.isPending || disconnect.isPending}
              onClick={() =>
                saved.active
                  ? disconnect.mutate(undefined)
                  : connect.mutate(saved.id)
              }
              data-testid="mixer-connection-button"
            >
              {t(saved.active ? 'setup.current.disconnect' : 'mixers.connect')}
            </Button>
          )
        }
      />
      <MixerNameSection key={saved.id} saved={saved} canSetup={canSetup} />
      {saved.active && <SoloLoopCard canSetup={canSetup} />}
      <SettingsSection title={t('mixersPage.backups')} testId="mixer-backups">
        <MixComparisonProvider>
          <SceneList
            kind="backup"
            consoleId={saved.id}
            canTake={isConnected}
            note={t('mixersPage.backupsNote')}
            testId="mixer-backup-list"
          />
          <BackupComparison />
        </MixComparisonProvider>
      </SettingsSection>
      {isConnected && traits?.outputs && (
        <SettingsSection
          title={t('routingFx.sections.routing')}
          description={t(
            traits.family === 'wing'
              ? 'routingFx.descriptions.anyRouting'
              : 'routingFx.descriptions.routing',
          )}
          testId="mixer-routing"
        >
          <RoutingSection />
        </SettingsSection>
      )}
      {isConnected && traits?.preferences && (
        <SettingsSection
          title={t('routingFx.sections.preferences')}
          description={t('routingFx.descriptions.preferences')}
          testId="mixer-preferences"
        >
          <PreferencesSection />
        </SettingsSection>
      )}
      {canSetup && (
        <RemoveMixerSection
          saved={saved}
          onRemoved={() => navigate({ to: '/settings/mixing/devices' })}
        />
      )}
    </SettingsSubpage>
  )
}
