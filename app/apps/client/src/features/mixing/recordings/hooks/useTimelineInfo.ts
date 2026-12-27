import { useTranslation } from 'react-i18next'

import { useInfo } from '../../hooks/useInfoLine'

/** What a part of the timeline does, for the info line; the right-click menu is told only to who may add notes. */
export function useTimelineInfo(what: string, canEdit: boolean) {
  const { t } = useTranslation('mixing')
  return useInfo(canEdit ? `${what}; ${t('recordings.info.noteMenu')}` : what)
}
