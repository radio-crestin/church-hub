// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

const QUOTED = `'(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*"`
/** One `..name=value,` of a dump, or a bare `word,`: the rest of a list the value before it began. */
const ENTRY = new RegExp(
  `(\\.*)([^=,]+)=(${QUOTED}|[^,]*)(?:,|$)|([^,]*),`,
  'y',
)

const unquoted = (text: string) =>
  /^(['"]).*\1$/s.test(text) ? text.slice(1, -1).replace(/\\(.)/g, '$1') : text

/**
 * A node's dump (`/ch/1 ,s *`) as path → text. The WING writes it as one walk of the tree: `in.set.inv=0` goes down
 * two levels, the names after it stay in that node, and each leading dot goes up one (`.conn.grp=LCL` after `in.set`).
 */
export function parseWingDump(root: string, text: string): Map<string, string> {
  const values = new Map<string, string>()
  const at = root.split('/').filter(Boolean)
  const depth = at.length
  const line = text.trim()
  let last = ''
  ENTRY.lastIndex = 0
  while (ENTRY.lastIndex < line.length) {
    const entry = ENTRY.exec(line)
    if (!entry) break
    const [, dots = '', name, value = '', more = ''] = entry
    if (name === undefined) {
      if (last && more) values.set(last, `${values.get(last)},${more}`)
      continue
    }
    at.length = Math.max(depth, at.length - dots.length)
    const steps = name.trim().split('.')
    const leaf = steps.pop() ?? ''
    at.push(...steps)
    last = [...at, leaf].join('/')
    values.set(last, unquoted(value))
  }
  return values
}
