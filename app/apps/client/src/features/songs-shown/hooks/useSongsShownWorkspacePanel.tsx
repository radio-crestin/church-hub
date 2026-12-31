import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  SIDE_PANEL_MAX_WIDTH,
  useWorkspaceSection,
  type WorkspacePanel,
} from '~/features/workspace'
import { SongsShownPanel } from '../components/SongsShownPanel'

export const SONGS_SHOWN_PANEL_ID = 'history'

interface SongsShownWorkspacePanelOptions {
  workspaceId: string
  isLargeScreen: boolean
  startsShown: boolean
  activeSongId?: number
  onOpenSong: (songId: number) => void
}

/** A song page's Istoric: a section on a computer, a tab where they are tabs. */
export function useSongsShownWorkspacePanel({
  workspaceId,
  isLargeScreen,
  startsShown,
  activeSongId,
  onOpenSong,
}: SongsShownWorkspacePanelOptions): WorkspacePanel {
  const { t } = useTranslation('songs')
  const section = useWorkspaceSection(
    `${workspaceId}:history-open`,
    History,
    startsShown,
  )
  return {
    id: SONGS_SHOWN_PANEL_ID,
    title: t('shown.title'),
    maxColumnWidth: SIDE_PANEL_MAX_WIDTH,
    section,
    render: () => (
      <SongsShownPanel
        activeSongId={activeSongId}
        onOpenSong={onOpenSong}
        onHide={isLargeScreen ? () => section.setShown(false) : undefined}
      />
    ),
  }
}
