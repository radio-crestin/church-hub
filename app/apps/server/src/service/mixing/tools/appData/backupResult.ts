import { MixingInputError } from '../../console/mixingErrors'

/** What each failure of the backup service means, for the agent reading it. */
const ERRORS: Record<string, string> = {
  no_local_path:
    'No backup folder is set: choose one in Settings › Backup first',
  not_found: 'No such backup file: see app_data_backup_files',
  already_exists: 'A backup of that name is in the backup folder already',
  invalid_file_name: 'That is not a Church Hub backup: see data_backup_list',
}

/** A backup service result's value, or its failure as an error the caller reads. */
export function backupResult<T extends { success: boolean; error?: string }>(
  result: T,
): T & { success: true } {
  if (result.success) return result as T & { success: true }
  const code = result.error ?? 'failed'
  throw new MixingInputError(ERRORS[code] ?? code)
}
