/** The prompt with what the person asked: in place of `$ARGUMENTS`, else after it. */
export function fillArguments(body: string, args: string | undefined): string {
  const given = args?.trim() ?? ''
  if (body.includes('$ARGUMENTS')) return body.replaceAll('$ARGUMENTS', given)
  return given ? `${body}\n\n${given}` : body
}
