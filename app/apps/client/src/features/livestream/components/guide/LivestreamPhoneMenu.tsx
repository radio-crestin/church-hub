import { BookOpen } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { LivestreamGuideModal } from './LivestreamGuideModal'

/** The setup guide under ⋯ in a phone's top bar, after the page's own rows. */
export function LivestreamPhoneMenu({
  items = [],
}: {
  items?: ActionMenuItem[]
}) {
  const { t } = useTranslation(['livestream', 'common'])
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <ActionMenu
        items={[
          ...items,
          {
            id: 'guide',
            label: t('guide.open'),
            icon: <BookOpen strokeWidth={1.5} />,
            onSelect: () => setIsOpen(true),
            testId: 'livestream-guide-item',
          },
        ]}
        label={t('common:actionsMenu.trigger')}
        testId="livestream-actions-menu"
      />
      <LivestreamGuideModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  )
}
