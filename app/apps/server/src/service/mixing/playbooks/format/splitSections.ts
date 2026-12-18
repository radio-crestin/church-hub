const STEPS_HEADING = /^##\s+Steps\s*$/im
const SECTION_HEADING = /^##\s/

/** The body around "## Steps": the intro, the steps' text (null without the heading) and what follows the next "##" section. */
export function splitSections(body: string): {
  intro: string
  stepsText: string | null
  outro: string
} {
  const heading = STEPS_HEADING.exec(body)
  if (!heading) return { intro: body.trim(), stepsText: null, outro: '' }
  const intro = body.slice(0, heading.index).trim()
  const rest = body.slice(heading.index + heading[0].length)
  const lines = rest.split(/\r?\n/)
  const end = lines.findIndex((line) => SECTION_HEADING.test(line))
  if (end === -1) return { intro, stepsText: rest, outro: '' }
  return {
    intro,
    stepsText: lines.slice(0, end).join('\n'),
    outro: lines.slice(end).join('\n').trim(),
  }
}
