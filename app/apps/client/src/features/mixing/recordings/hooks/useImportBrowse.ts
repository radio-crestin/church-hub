import { useQuery } from '@tanstack/react-query'

import { callMixingTool } from '../../agents/service/callMixingTool'
import type { BrowseResult } from '../types'

/** A folder on the computer running Church Hub, for the import browser (its home folder when none). */
export function useImportBrowse(path: string | undefined) {
  return useQuery({
    queryKey: ['mixing', 'recordingImportBrowse', path ?? null],
    queryFn: () =>
      callMixingTool<BrowseResult>(
        'recording_import_browse',
        path ? { path } : {},
      ),
  })
}
