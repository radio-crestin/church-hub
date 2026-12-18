import { useTranslation } from 'react-i18next'

import { MixingNotice } from '../../components/MixingNotice'

/** Placeholder until this section is built (CH-323). */
export function SnapshotsSection() {
  const { t } = useTranslation('mixing')
  return <MixingNotice>{t('routingFx.descriptions.snapshots')}</MixingNotice>
}
