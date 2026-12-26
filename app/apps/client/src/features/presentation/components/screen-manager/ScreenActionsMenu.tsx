import {
  Cast,
  Copy,
  CopyPlus,
  ExternalLink,
  QrCode,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'

interface ScreenActionsMenuProps {
  onExport: () => void
  onCopyUrl: () => void
  /** Shows it on another device by a link (T-214). */
  onShowElsewhere: () => void
  /** Lets anyone with a link watch it live (T-3028); left out where it can't be. */
  onShareLive?: () => void
  onDuplicate: () => void
  onDelete: () => void
  isDuplicating: boolean
}

/** What else can be done with the chosen screen, beside the tabs. */
export function ScreenActionsMenu({
  onExport,
  onCopyUrl,
  onShowElsewhere,
  onShareLive,
  onDuplicate,
  onDelete,
  isDuplicating,
}: ScreenActionsMenuProps) {
  const { t } = useTranslation('settings')

  const actions: ActionMenuItem[] = [
    {
      id: 'show-elsewhere',
      label: t('sections.screens.link.action'),
      icon: <QrCode size={16} strokeWidth={1.5} />,
      onSelect: onShowElsewhere,
      testId: 'screen-show-elsewhere',
    },
    ...(onShareLive
      ? [
          {
            id: 'share-live',
            label: t('sections.screens.share.action'),
            icon: <Cast size={16} strokeWidth={1.5} />,
            onSelect: onShareLive,
            testId: 'screen-share-live',
          },
        ]
      : []),
    {
      id: 'export',
      label: t('sections.screens.export.title'),
      icon: <ExternalLink size={16} strokeWidth={1.5} />,
      onSelect: onExport,
      testId: 'screen-export',
    },
    {
      id: 'copy-url',
      label: t('sections.screens.actions.copyUrl'),
      icon: <Copy size={16} strokeWidth={1.5} />,
      onSelect: onCopyUrl,
      testId: 'screen-copy-url',
    },
    {
      id: 'duplicate',
      label: t('sections.screens.actions.duplicate'),
      icon: <CopyPlus size={16} strokeWidth={1.5} />,
      onSelect: onDuplicate,
      disabled: isDuplicating,
      testId: 'screen-duplicate',
    },
    {
      id: 'delete',
      label: t('sections.screens.actions.delete'),
      icon: <Trash2 size={16} strokeWidth={1.5} />,
      onSelect: onDelete,
      testId: 'screen-delete',
    },
  ]

  return (
    <ActionMenu
      items={actions}
      label={t('sections.screens.actions.menu')}
      testId="screen-actions-menu"
    />
  )
}
