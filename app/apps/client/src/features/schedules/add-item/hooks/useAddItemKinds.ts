import {
  BookOpen,
  Camera,
  FileText,
  FileUp,
  Film,
  Globe,
  ListMusic,
  ListTree,
  type LucideIcon,
  Megaphone,
  MonitorOff,
  Music,
  Presentation,
  Timer,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { hasChurchPc } from '~/features/app-runtime'
import { useCountdownSetting } from '~/features/countdown/hooks/useCountdownSetting'
import type { AddItemKind, AddItemWindows } from '../types'

/**
 * Every kind of item one can add here. Music and OBS scenes are the church
 * PC's: none to add with it off. The countdown is offered once the church
 * turned it on in Settings.
 */
export function useAddItemKinds(
  windows: AddItemWindows,
  onFindSong: () => void,
): AddItemKind[] {
  const { t } = useTranslation('common')
  const { enabled: hasCountdown } = useCountdownSetting()
  const { onAddMedia, onAddScene } = windows

  /** `key` names its texts too; without `opens` it isn't offered. */
  const kind = (
    key: string,
    icon: LucideIcon,
    opens: (() => void) | undefined | false,
  ): AddItemKind[] =>
    opens
      ? [
          {
            key,
            icon,
            title: t(`addMenu.${key}`),
            detail: t(`addMenu.${key}Description`),
            opens,
          },
        ]
      : []

  return [
    ...kind('song', Music, onFindSong).map((song) => ({
      ...song,
      staysHere: true,
    })),
    ...kind('verseteTineri', FileText, () =>
      windows.onAddSlide('versete_tineri'),
    ),
    ...kind('announcement', Megaphone, () =>
      windows.onAddSlide('announcement'),
    ),
    ...kind('blank', MonitorOff, windows.onAddBlankScreen),
    ...kind('scene', Camera, hasChurchPc() && onAddScene),
    ...kind(
      'music',
      ListMusic,
      hasChurchPc() && onAddMedia && (() => onAddMedia('music')),
    ),
    ...kind('video', Film, onAddMedia && (() => onAddMedia('video'))),
    ...kind('webPage', Globe, onAddMedia && (() => onAddMedia('web_page'))),
    ...kind('verses', BookOpen, onAddMedia && (() => onAddMedia('verses'))),
    ...kind(
      'countdown',
      Timer,
      hasCountdown && onAddMedia && (() => onAddMedia('countdown')),
    ),
    ...kind('slides', Presentation, windows.onAddDeck),
    ...kind('importPptx', FileUp, windows.onImportPptx),
    ...kind('program', ListTree, windows.onAddProgram),
  ]
}
