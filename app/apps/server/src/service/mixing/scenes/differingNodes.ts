/** `/ch/01/dyn/par` of `/ch/01/dyn/par 0.5 3`. */
const nodeOf = (line: string) => {
  const end = line.indexOf(' ')
  return end < 0 ? line : line.slice(0, end)
}

/** Whether the node or one it is under is among `nodes`. */
function isUnder(node: string, nodes: ReadonlySet<string>): boolean {
  for (let end = node.length; end > 0; end = node.lastIndexOf('/', end - 1)) {
    if (nodes.has(node.slice(0, end))) return true
  }
  return false
}

/**
 * The lines of two scenes at the nodes that aren't the same in both, and at
 * those under them (what a changed model resets): a WING's scene is some
 * four thousand lines, of which two reads seldom differ in more than a few.
 */
export function differingNodes(
  before: string[],
  after: string[],
): [string[], string[]] {
  const [old, next] = [new Set(before), new Set(after)]
  const nodes = new Set([
    ...before.filter((line) => !next.has(line)).map(nodeOf),
    ...after.filter((line) => !old.has(line)).map(nodeOf),
  ])
  const own = (lines: string[]) =>
    lines.filter((line) => isUnder(nodeOf(line), nodes))
  return [own(before), own(after)]
}
