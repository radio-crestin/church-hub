/** A blank screen's text: its first line names it, the rest reads as its note. */
export function blankScreenText(text: string | null): {
  title: string
  rest: string
} {
  const [title = '', ...rest] = (text ?? '').split('\n')
  return { title, rest: rest.join('\n').trim() }
}
