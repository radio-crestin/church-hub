import ts from 'typescript'

export type JsxTag = ts.JsxOpeningElement | ts.JsxSelfClosingElement

export function findAttribute(
  tag: JsxTag,
  name: string,
): ts.JsxAttribute | undefined {
  return tag.attributes.properties.find(
    (property): property is ts.JsxAttribute =>
      ts.isJsxAttribute(property) && property.name.getText() === name,
  )
}

/** Every string literal in the attribute, whichever branch it is in. */
export function stringValues(attribute: ts.JsxAttribute): string[] {
  const values: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node))
      values.push(node.text)
    ts.forEachChild(node, visit)
  }
  if (attribute.initializer) visit(attribute.initializer)
  return values
}
