import { useTranslation } from 'react-i18next'

import { PageHeader } from '~/ui/page'
import { MixingMenu } from './MixingMenu'
import { ConfigurationPicker } from '../../mixers/components/ConfigurationPicker'
import { MixerPicker } from '../../mixers/components/MixerPicker'
import type { VirtualMixerDialog } from '../../mixers/virtual/types'

interface MixingPhoneHeaderProps {
  showsStrips: boolean
  /** Where the view puts what it shows for a while (Clear solo): here it moves no fader. */
  toolsRef: (slot: HTMLElement | null) => void
  onVirtualDialog?: (dialog: VirtualMixerDialog) => void
  /** Opens the list that arranges the tabs; none in a tab's own window. */
  onArrangeTabs?: () => void
}

/**
 * The Mixer's top bar on a phone: the mixer shown and its configuration under
 * its name, each tapped to choose another, and ⋮ with the rest.
 */
export function MixingPhoneHeader({
  showsStrips,
  toolsRef,
  onVirtualDialog,
  onArrangeTabs,
}: MixingPhoneHeaderProps) {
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
      actions={
        <>
          <span ref={toolsRef} className="contents" />
          <MixingMenu
            showsStrips={showsStrips}
            isWide={false}
            onVirtualDialog={onVirtualDialog}
            onArrangeTabs={onArrangeTabs}
          />
        </>
      }
    />
  )
}
