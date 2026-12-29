import { useQuery } from '@tanstack/react-query'

import { readMixingTool } from '../../agents/service/readMixingTool'
import type { BrowseResult } from '../types'

/** A folder on the computer running Church Hub, for the import browser (its home folder when none). */
export function useImportBrowse(path: string | undefined) {
  return useQuery({
    queryKey: ['mixing', 'recordingImportBrowse', path ?? null],
    queryFn: () =>
      readMixingTool<BrowseResult>(
        'recording_import_browse',
        path ? { path } : {},
      ),
  })
}
