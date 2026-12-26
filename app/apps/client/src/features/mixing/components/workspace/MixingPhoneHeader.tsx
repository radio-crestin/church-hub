import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { PageHeader } from '~/ui/page'
import { MixingMenu } from './MixingMenu'
import { MixerPicker } from '../../mixers/components/MixerPicker'

/**
 * The Mixer's top bar on a phone: the mixer shown under its name, tapped to
 * open another, and ⋯. The rest stays in the control bar under it.
 */
export function MixingPhoneHeader(
  shows: Pick<ComponentProps<typeof MixingMenu>, 'showsDesk' | 'showsStrips'>,
) {
  const { t } = useTranslation('mixing')
  return (
    <PageHeader
      title={t('title')}
      meta={<MixerPicker />}
      actions={<MixingMenu {...shows} isWide={false} />}
    />
  )
}
