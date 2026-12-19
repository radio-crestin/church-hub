import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const stamp = (date: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}${p(date.getMinutes())}`
}

const topicSlug = (topic: string) =>
  topic
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'notes'

/** A new dated folder in a workspace's history ("2026-10-23 1530 vocal-eq"; "-2" for a second in the same minute). */
export function newHistoryDir(
  workspace: string,
  topic: string,
  now = new Date(),
): string {
  const base = join(workspace, 'history', `${stamp(now)} ${topicSlug(topic)}`)
  let dir = base
  for (let n = 2; existsSync(dir); n++) dir = `${base}-${n}`
  mkdirSync(dir, { recursive: true })
  return dir
}
