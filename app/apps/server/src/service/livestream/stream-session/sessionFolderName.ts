const pad = (value: number) => String(value).padStart(2, '0')

/**
 * `2026-12-13_10-00_<id>`, in this PC's local time: folders sort by date and
 * read as the service they hold.
 */
export function sessionFolderName(id: string, startedAt: number): string {
  const at = new Date(startedAt)
  const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
  return `${date}_${pad(at.getHours())}-${pad(at.getMinutes())}_${id}`
}
