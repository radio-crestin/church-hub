import { mkdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Makes a backup in a folder of `dataDir` and restores it: the copying,
 * cleaning and checking run in the backup's worker thread, and the restore
 * replaces the database file the server has open (Windows refuses that
 * while a thread still holds it). True when the server answers from the
 * restored database.
 */
export async function smokeBackup(
  baseUrl: string,
  cookie: string,
  dataDir: string,
): Promise<boolean> {
  async function api(method: string, path: string, body?: unknown) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!response.ok) {
      throw new Error(
        `${method} ${path} answered ${response.status}: ${await response.text()}`,
      )
    }
    return response.json()
  }

  const localBackupPath = join(realpathSync(dataDir), 'smoke-backups')
  mkdirSync(localBackupPath)
  await api('PUT', '/api/backup/config', { localBackupPath })
  await api('POST', '/api/backup/local/now')
  const { data } = (await api('GET', '/api/backup/local/list')) as {
    data: { backups: { name: string }[] }
  }
  const fileName = data.backups[0]?.name
  await api('POST', '/api/backup/local/restore', { fileName })
  const users = await fetch(`${baseUrl}/api/auth/local-users`)
  return users.ok
}
