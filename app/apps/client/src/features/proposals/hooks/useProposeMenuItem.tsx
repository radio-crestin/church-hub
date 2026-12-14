import { Send } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import type { ContextMenuItem } from '~/ui/menu'
import { useProposalRole } from './useProposalRole'
import { openProposeDialog } from '../store/proposeRequest'
import type { ProposeRequest } from '../types'

/**
 * A menu's "Propose" row (a song, a slide, a verse), for who may propose
 * but not present; null for everyone else.
 */
export function useProposeMenuItem() {
  const { t } = useTranslation('proposals')
  const { canPropose } = useProposalRole()
  return useCallback(
    (request: ProposeRequest): ContextMenuItem | null =>
      canPropose
        ? {
            id: 'propose',
            label: t('propose'),
            icon: <Send strokeWidth={1.5} />,
            onSelect: () => openProposeDialog(request),
            testId: 'menu-propose',
          }
        : null,
    [canPropose, t],
  )
}
