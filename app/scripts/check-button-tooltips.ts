/**
 * Fails when a button in the client could leave the user guessing:
 *
 * - a button, link or `role="button"` whose content shows no words, or stops
 *   showing them (a label hidden on a narrow window), without an `aria-label`
 *   (or `aria-labelledby`, `data-tooltip`). The app's tooltip shows that name
 *   (apps/client/src/ui/tooltip), and screen readers read it;
 * - a browser tooltip (`title` on an element): use `data-tooltip`, which looks
 *   the same everywhere and works from the keyboard.
 *
 * Usage: bun scripts/check-button-tooltips.ts [folder] (default: the client)
 */
import { join, resolve } from 'node:path'
import { Glob } from 'bun'
import ts from 'typescript'

import { showsWords } from './button-tooltips/showsWords'
import { type JsxTag, findAttribute, stringValues } from './button-tooltips/jsx'

const CONTROLS = new Set(['a', 'button', 'summary', 'Button', 'PanelHeaderButton'])
const CONTROL_ROLES = new Set([
  'button',
  'link',
  'menuitem',
  'menuitemradio',
  'option',
  'radio',
  'tab',
])
const NAMES = ['aria-label', 'aria-labelledby', 'data-tooltip']
/** Components that hand their `title` to the element they draw. */
const PASS_TITLE_ON = new Set(['Button', 'Link', 'PanelHeaderButton'])
/** Elements whose `title` is their name, not a tooltip. */
const NAMED_BY_TITLE = new Set(['iframe'])

/** `<Trans components={{ site: <a /> }} />`: the translation has its words. */
function isFilledByTranslation(tag: JsxTag): boolean {
  let node: ts.Node = tag
  while (ts.isJsxElement(node.parent) || !ts.isJsxAttribute(node)) {
    if (!node.parent) return false
    node = node.parent
    if (ts.isJsxElement(node) || ts.isStatement(node)) return false
  }
  return node.name.getText() === 'components'
}

function isControl(tag: JsxTag): boolean {
  const name = tag.tagName.getText()
  // `Link` is also the name of an icon, which leads nowhere.
  if (name === 'Link') return !!findAttribute(tag, 'to')
  if (CONTROLS.has(name)) return true
  const role = findAttribute(tag, 'role')
  return !!role && stringValues(role).some((value) => CONTROL_ROLES.has(value))
}

function problemOf(tag: JsxTag): string | null {
  const name = tag.tagName.getText()
  const drawsElement = /^[a-z]/.test(name) || PASS_TITLE_ON.has(name)
  if (drawsElement && !NAMED_BY_TITLE.has(name) && findAttribute(tag, 'title'))
    return `<${name}> has a browser tooltip: use data-tooltip instead of title`
  if (!isControl(tag) || findAttribute(tag, 'hidden')) return null
  if (NAMES.some((attr) => findAttribute(tag, attr))) return null
  const children = ts.isJsxOpeningElement(tag) ? tag.parent.children : []
  // `<button {...props} />`: the wrapper's callers give the content and name.
  const isWrapper =
    children.length === 0 && tag.attributes.properties.some(ts.isJsxSpreadAttribute)
  if (isWrapper || isFilledByTranslation(tag) || children.some(showsWords)) return null
  return `<${name}> shows no words: give it an aria-label, which its tooltip shows`
}

async function problemsIn(file: string): Promise<string[]> {
  const text = await Bun.file(file).text()
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  )
  const problems: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningLikeElement(node)) {
      const problem = problemOf(node)
      const { line } = source.getLineAndCharacterOfPosition(node.getStart())
      if (problem) problems.push(`${file}:${line + 1} ${problem}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return problems
}

const folder = resolve(
  process.argv[2] ?? join(import.meta.dir, '../apps/client/src'),
)
const files = [...new Glob('**/*.tsx').scanSync(folder)].sort()
const problems = (
  await Promise.all(files.map((path) => problemsIn(join(folder, path))))
).flat()

if (problems.length > 0) {
  console.error(problems.join('\n'))
  console.error(`button tooltips: ${problems.length} to fix`)
  process.exit(1)
}
console.log('button tooltips: every button has its name')
