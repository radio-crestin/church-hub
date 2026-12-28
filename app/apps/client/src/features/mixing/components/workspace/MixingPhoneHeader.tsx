import { useTranslation } from 'react-i18next'

import { PageHeader } from '~/ui/page'
import { MixingMenu } from './MixingMenu'
import { ConfigurationPicker } from '../../mixers/components/ConfigurationPicker'
import { MixerPicker } from '../../mixers/components/MixerPicker'

/**
 * The Mixer's top bar on a phone: the mixer shown and its configuration under
 * its name, each tapped to choose another, and ⋯. The rest stays in the
 * control bar under it.
 */
export function MixingPhoneHeader({ showsStrips }: { showsStrips: boolean }) {
  const { t } = useTranslation('mixing')
  return (
    <PageHeader
      title={t('title')}
      meta={
        <div className="flex min-w-0 gap-4">
          <MixerPicker />
          <ConfigurationPicker />
        </div>
      }
      actions={<MixingMenu showsStrips={showsStrips} isWide={false} />}
    />
  )
}
