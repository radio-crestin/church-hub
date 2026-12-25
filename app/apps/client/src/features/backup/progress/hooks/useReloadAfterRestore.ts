import { useEffect, useRef } from 'react'

import type { BackupJob } from '../service/backupJob'

/**
 * Reloads this window once the restore it saw under way is done: all it
 * shows is the replaced database's, whichever window asked for the restore.
 */
export function useReloadAfterRestore(job: BackupJob | null | undefined) {
  const watched = useRef<string | null>(null)
  useEffect(() => {
    if (job?.kind !== 'restore') return
    if (job.status === 'running') watched.current = job.id
    else if (job.status === 'done' && watched.current === job.id) {
      window.location.reload()
    }
  }, [job])
}
