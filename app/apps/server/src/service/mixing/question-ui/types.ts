import type { QuestionUiInput } from './schemas/questionUiSchema'

/** An agent-made component as a chat item keeps it: its compiled frame is fetched by hash (app_ui_html). */
export interface ShownCustomUi {
  type: 'custom'
  title: string
  /** The compiled frame's key: sha-256 of the source and its data. */
  hash: string
}

/** A component as the chat shows it: a predefined one as the agent gave it, a custom one by its hash. */
export type ShownUi =
  | Exclude<QuestionUiInput, { type: 'custom' }>
  | ShownCustomUi
