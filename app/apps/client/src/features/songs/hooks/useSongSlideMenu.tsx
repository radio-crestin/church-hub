import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useProposeMenuItem } from '~/features/proposals/hooks/useProposeMenuItem'
import type { ProposeRequest } from '~/features/proposals/types'
import { useContextMenu } from '~/ui/menu'
import { useSlidePermissions } from './useSlidePermissions'
import { useSongSlideEditor } from './useSongSlideEditor'
import { useSongSlideMenuItems } from './useSongSlideMenuItems'

/** The slide a row of a slide list shows. */
export interface SongSlideMenuTarget {
  songId: number
  slideId: number
  /** The row's number in the list, which names the menu. */
  number: number
  onPresent: () => void
  /** Offered as "Propose" to who may propose but not present. */
  proposal?: ProposeRequest
}

/**
 * The right-click menu of a song's slide list, with its slide editor dialog:
 * `triggerProps` goes on every row, `element` once in the list. `canPresent`
 * says whether a double-click on a row may show it.
 */
export function useSongSlideMenu() {
  const { t } = useTranslation('songs')
  const menu = useContextMenu('slide-context-menu')
  const editor = useSongSlideEditor()
  const slideMenuItems = useSongSlideMenuItems()
  const proposeItem = useProposeMenuItem()
  const { triggerProps: menuTriggerProps } = menu
  const { openEditor } = editor

  const triggerProps = useCallback(
    (target: SongSlideMenuTarget) =>
      menuTriggerProps(() => ({
        label: t('slideMenu.label', { number: target.number }),
        items: [
          ...(target.proposal ? [proposeItem(target.proposal)] : []),
          ...slideMenuItems({
            onPresent: target.onPresent,
            onEdit: () => openEditor(target.songId, target.slideId),
          }),
        ].filter((item) => item !== null),
      })),
    [menuTriggerProps, t, slideMenuItems, openEditor, proposeItem],
  )

  const { canPresent } = useSlidePermissions()

  const element = (
    <>
      {menu.element}
      {editor.element}
    </>
  )

  return { triggerProps, element, canPresent }
}
