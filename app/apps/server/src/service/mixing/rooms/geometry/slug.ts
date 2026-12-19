/** A surface id made from its name: "front-left wall 2" → "front-left-wall-2". */
export function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'surface'
  )
}
