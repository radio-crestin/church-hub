import { type Node, parse } from 'acorn'

/** The frame's loop guard (uiBridge.ts): it throws once a task has looped too long. */
export const LOOP_GUARD = '__churchHubLoop'

const LOOPS = new Set([
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
])

type Loop = Node & { body: Node }

function loops(node: unknown, found: Loop[]): Loop[] {
  if (Array.isArray(node)) {
    for (const child of node) loops(child, found)
  } else if (node && typeof node === 'object' && 'type' in node) {
    if (LOOPS.has((node as Node).type)) found.push(node as Loop)
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') loops(value, found)
    }
  }
  return found
}

/**
 * Compiled component code with a call to the frame's loop guard at the top
 * of every loop's body, so a loop that never ends throws (and the app shows
 * the fallback) instead of freezing the renderer it shares with the app.
 */
export function protectLoops(code: string): string {
  const program = parse(code, { ecmaVersion: 'latest', sourceType: 'script' })
  const call = `${LOOP_GUARD}();`
  const inserts: [number, string][] = []
  for (const { body } of loops(program, [])) {
    if (body.type === 'BlockStatement') {
      inserts.push([body.start + 1, call])
    } else {
      inserts.push([body.start, `{${call}`], [body.end, '}'])
    }
  }
  inserts.sort(([a], [b]) => b - a)
  let out = code
  for (const [at, text] of inserts)
    out = out.slice(0, at) + text + out.slice(at)
  return out
}
