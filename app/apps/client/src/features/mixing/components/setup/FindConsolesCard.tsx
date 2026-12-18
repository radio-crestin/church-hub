import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { useConsoleConnection } from '../../hooks/useConsoleConnection'
import { useDiscoverConsoles } from '../../hooks/useDiscoverConsoles'
import type { MixingConsole } from '../../types'

interface FindConsolesCardProps {
  current: MixingConsole | null | undefined
  canSetup: boolean
}

/** Asks the network which mixers are there, and connects to the one picked. */
export function FindConsolesCard({ current, canSetup }: FindConsolesCardProps) {
  const { t } = useTranslation('mixing')
  const discover = useDiscoverConsoles()
  const { connect } = useConsoleConnection()
  const found = discover.data

  return (
    <SettingsSection
      testId="mixing-find-consoles"
      title={t('setup.find.title')}
      description={t('setup.find.description')}
      actions={
        <Button
          variant="secondary"
          size="sm"
          disabled={!canSetup || discover.isPending}
          onClick={() => discover.mutate({})}
          data-testid="mixing-search-network"
        >
          <Search strokeWidth={1.75} className="h-3.5 w-3.5" />
          {discover.isPending
            ? t('setup.find.searching')
            : t('setup.find.search')}
        </Button>
      }
    >
      {discover.isError && (
        <p className="text-sm text-fg-label">{t('setup.find.failed')}</p>
      )}
      {found?.length === 0 && (
        <p data-testid="mixing-none-found" className="text-sm text-fg-label">
          {t('setup.find.none')}
        </p>
      )}
      {found && found.length > 0 && (
        <ul className="flex flex-col gap-1">
          {found.map((mixer) => {
            const isCurrent =
              current?.host === mixer.host && current.port === mixer.port
            return (
              <li
                key={`${mixer.host}:${mixer.port}`}
                className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-hover"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg">
                    {[mixer.model, mixer.name].filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-xs tabular-nums text-fg-hint">
                    {mixer.host}:{mixer.port}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={!canSetup || isCurrent || connect.isPending}
                  onClick={() =>
                    connect.mutate({
                      kind: mixer.kind,
                      host: mixer.host,
                      port: mixer.port,
                    })
                  }
                >
                  {isCurrent ? t('setup.find.connected') : t('setup.connect')}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </SettingsSection>
  )
}
