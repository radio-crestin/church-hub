/** A note as "Edit as text" writes it, under its entry: "// Ana reads". */
export const noteLines = (note: string | null): string[] =>
  note ? note.split('\n').map((line) => `// ${line}`.trimEnd()) : []
