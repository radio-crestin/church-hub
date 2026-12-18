/** A session file as a plain tree of elements: name, attributes, children in document order. */
export interface XmlNode {
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
}

/** The first child named `name`. */
export function child(
  node: XmlNode | undefined,
  name: string,
): XmlNode | undefined {
  return node?.children.find((c) => c.name === name)
}

/** Every child named `name`. */
export function children(node: XmlNode | undefined, name: string): XmlNode[] {
  return node?.children.filter((c) => c.name === name) ?? []
}

/** The element at a path of child names: at(set, 'LiveSet', 'Tracks'). */
export function at(
  node: XmlNode | undefined,
  ...names: string[]
): XmlNode | undefined {
  return names.reduce<XmlNode | undefined>((n, name) => child(n, name), node)
}

/** Ableton-style `<Name Value="…"/>`: the Value attribute of a child path. */
export function valueAt(
  node: XmlNode | undefined,
  ...names: string[]
): string | undefined {
  return at(node, ...names)?.attrs.Value
}

/** Every element named `name` under `node`, depth first. */
export function descendants(
  node: XmlNode,
  name: string,
  out: XmlNode[] = [],
): XmlNode[] {
  for (const c of node.children) {
    if (c.name === name) out.push(c)
    descendants(c, name, out)
  }
  return out
}
