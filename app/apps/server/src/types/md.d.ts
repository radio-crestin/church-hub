/** Markdown embedded with `with { type: 'text' }`: its text (Mixing's built-in playbooks). */
declare module '*.md' {
  const text: string
  export default text
}
