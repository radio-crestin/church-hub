import { useTranslation } from 'react-i18next'

import { useMixerDialog } from '../../hooks/useMixerDialog'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'
import { ConfigurationList } from '../../mixers/components/ConfigurationList'
import { ConsoleSnapshotsRow } from '../../mixers/components/ConsoleSnapshotsRow'
import { useOpenMixer } from '../../mixers/hooks/useOpenMixer'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import { MetersSection } from '../../routing-fx/meters/MetersSection'
import { SnapshotsSection } from '../../routing-fx/snapshots/SnapshotsSection'

/** The windows over the faders the address can open (useMixerDialog). */
export function MixerDialogs() {
  const { t } = useTranslation('mixing')
  const { dialog, closeDialog } = useMixerDialog()
  const { mixer } = useOpenMixer()
  if (dialog === 'meters')
    return (
      <HostFxDialog
        title={t('bar.meters')}
        description={t('bar.metersAbout')}
        onClose={closeDialog}
        testId="mixing-meters-dialog"
      >
        <MetersSection />
      </HostFxDialog>
    )
  if (dialog === 'snapshots')
    return (
      <HostFxDialog
        title={t('routingFx.sections.snapshots')}
        description={t('routingFx.descriptions.snapshots')}
        onClose={closeDialog}
        testId="mixing-console-snapshots-dialog"
      >
        <SnapshotsSection />
      </HostFxDialog>
    )
  if (dialog === 'configuration' && mixer)
    return (
      <HostFxDialog
        title={t('mixers.configurationsOf', { name: mixerName(mixer, t) })}
        onClose={closeDialog}
        testId="mixer-configurations"
      >
        <ConfigurationList mixer={mixer} onSwitched={closeDialog} />
        <ConsoleSnapshotsRow onOpened={() => undefined} />
      </HostFxDialog>
    )
  return null
}
