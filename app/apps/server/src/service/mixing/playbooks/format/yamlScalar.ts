/** A frontmatter value: plain when YAML reads it back unchanged, else double-quoted. */
export function yamlScalar(value: string): string {
  const plain =
    /^[^\s"'[\]{}#&*!|>%@`,-][^#]*$/.test(value) &&
    !/:\s/.test(value) &&
    !/\s$/.test(value)
  return plain ? value : JSON.stringify(value)
}
