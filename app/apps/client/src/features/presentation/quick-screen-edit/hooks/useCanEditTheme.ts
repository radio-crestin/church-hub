import type { SlideTemplate } from '~/features/slide-templates/types'
import { useHasPermission } from '~/ui/PermissionGate'
import type { ThemeSource } from '../types'
import { themeHolderOf } from '../utils/themeHolderOf'

/**
 * Whether the user may change the theme in use: a presentation's own takes
 * the right to edit presentations; a built-in one is copied, so the right to
 * choose another theme where it was chosen.
 */
export function useCanEditTheme() {
  const canEditScreens = useHasPermission('displays.edit')
  const canEditPresentations = useHasPermission('programs.edit')
  const canPresentVerses = useHasPermission('bible.present_now')
  return (
    source: ThemeSource,
    template: Pick<SlideTemplate, 'bundledKey' | 'scheduleId'>,
  ): boolean => {
    if (!canEditScreens) return false
    if (template.scheduleId !== null) return canEditPresentations
    if (source.kind !== 'content' || !template.bundledKey) return true
    const holder = themeHolderOf(source.content)
    if (!holder) return false
    return holder.kind === 'schedule' ? canEditPresentations : canPresentVerses
  }
}
