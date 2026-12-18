import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { type ClaudeMessageLine, claudeItems } from './claudeItems'
import { mixingLogger } from '../../../logger'
import type { ConversationItem } from '../types'

/**
 * Where Claude Code keeps a session's transcript: its config folder
 * (`CLAUDE_CONFIG_DIR`, else `~/.claude`), `projects/`, the working folder
 * with every character but letters and digits made `-`, `<id>.jsonl`.
 */
export function claudeTranscriptPath(cwd: string, sessionId: string): string {
  const config = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  return join(
    config,
    'projects',
    cwd.replace(/[^a-zA-Z0-9]/g, '-'),
    `${sessionId}.jsonl`,
  )
}

/** Whether Claude Code has a session to resume (`--resume`), not only an id. */
export function claudeSessionExists(cwd: string, sessionId: string): boolean {
  return existsSync(claudeTranscriptPath(cwd, sessionId))
}

/**
 * A Claude Code session's conversation from its transcript, so a session
 * continued from its terminal shows what was said there too. Nothing when
 * there is none yet; a line it can't read is skipped.
 */
export function readClaudeTranscript(
  cwd: string,
  sessionId: string,
): ConversationItem[] {
  const path = claudeTranscriptPath(cwd, sessionId)
  if (!existsSync(path)) return []
  const items: ConversationItem[] = []
  const index = new Map<string, number>()
  const known = (id: string) => {
    const i = index.get(id)
    return i === undefined ? undefined : items[i]
  }
  for (const text of readFileSync(path, 'utf8').split('\n')) {
    if (!text.trim()) continue
    let line: ClaudeMessageLine
    try {
      line = JSON.parse(text)
    } catch {
      mixingLogger.debug('A transcript line could not be read', { path })
      continue
    }
    for (const item of claudeItems(line, known, { withUser: true })) {
      const i = index.get(item.id)
      if (i === undefined) {
        index.set(item.id, items.length)
        items.push(item)
      } else {
        items[i] = item
      }
    }
  }
  // A tool the transcript never saw finish ended with its session.
  return items.map((item) =>
    item.kind === 'tool' && item.status === 'running'
      ? { ...item, status: 'done' }
      : item,
  )
}
