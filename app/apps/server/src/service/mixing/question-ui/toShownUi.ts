import { compileCustomUi } from './custom/compileCustomUi'
import { isControlUi, resolveControlUi } from './resolve/resolveControlUi'
import type { QuestionUiInput } from './schemas/questionUiSchema'
import type { ShownUi } from './types'

/**
 * A component as the chat keeps it (a mixer control with the values `of`
 * names read from the console, an agent-made one compiled, by its hash) and
 * what the agent should hear about it: classes that make nothing.
 */
export async function toShownUi(
  ui: QuestionUiInput,
): Promise<{ shown: ShownUi; warnings: string[] }> {
  if (isControlUi(ui))
    return { shown: await resolveControlUi(ui), warnings: [] }
  if (ui.type !== 'custom') return { shown: ui, warnings: [] }
  const { hash, unknownClasses } = await compileCustomUi(ui)
  return {
    shown: { type: 'custom', title: ui.title, hash },
    warnings: unknownClasses.length
      ? [
          `These classes make no style (colours come only from the design tokens: bg-panel, bg-field, text-fg, text-fg-hint, border-line, bg-primary…): ${unknownClasses.join(' ')}`,
        ]
      : [],
  }
}
