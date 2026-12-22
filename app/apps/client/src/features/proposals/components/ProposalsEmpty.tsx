import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '~/ui/page'

/** A proposals list with nothing in it, and what will appear there. */
export function ProposalsEmpty({ hint }: { hint: string }) {
  const { t } = useTranslation('proposals')
  return (
    <EmptyState
      icon={Inbox}
      title={t('panel.empty')}
      hint={hint}
      testId="proposals-empty"
    />
  )
}
