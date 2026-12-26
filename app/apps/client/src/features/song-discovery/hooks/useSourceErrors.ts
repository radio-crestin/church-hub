import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useSongUpdates } from './useSongUpdates'
import { songSourceErrorText } from '../service/songSourcesApi'

/**
 * Why the server's last check of each source failed, by source id, as the
 * user reads it: the HTTP status the download got ("Download failed: 403
 * Forbidden"), or the error itself. None of a source turned off: it is not
 * tried again, so its last error would stay.
 */
export function useSourceErrors(): Map<string, string> {
  const { t } = useTranslation('songDiscovery')
  const { state } = useSongUpdates()
  return useMemo(
    () =>
      new Map(
        (state?.sources ?? []).flatMap((update) =>
          update.error && !state?.offSourceIds.includes(update.sourceId)
            ? [
                [
                  update.sourceId,
                  update.httpStatus
                    ? t('source.downloadFailed', { status: update.httpStatus })
                    : t('source.checkFailed', {
                        error: songSourceErrorText(update.error),
                      }),
                ] as const,
              ]
            : [],
        ),
      ),
    [state, t],
  )
}
