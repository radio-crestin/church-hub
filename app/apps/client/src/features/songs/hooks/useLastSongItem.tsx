import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ActionMenuItem } from '~/ui/menu'

/**
 * The way back to the song shown last, as a row of a page's ⋯ menu on a phone
 * or a tablet; a wider header has it as a button (LastSongButton).
 */
export function useLastSongItem(
  lastSong: { title: string; onOpen: () => void; testId: string } | null,
): ActionMenuItem[] {
  const { t } = useTranslation('songs')
  if (!lastSong) return []
  return [
    {
      id: 'open-last-song',
      label: t('lastSong.open', { title: lastSong.title }),
      icon: <History strokeWidth={1.5} />,
      onSelect: lastSong.onOpen,
      testId: lastSong.testId,
    },
  ]
}
