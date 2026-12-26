import { boldParts } from '../utils/bold'

interface RichTextProps {
  /** A sentence with its names marked (`bold`). */
  text: string
  /** Quieter: an automation that is off. */
  dim?: boolean
}

/** A sentence with its names in bold. */
export function RichText({ text, dim = false }: RichTextProps) {
  return (
    <span className={dim ? 'text-fg-hint' : 'text-fg-label'}>
      {boldParts(text).map((part, index) =>
        part.bold ? (
          <b
            // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one sentence, in its order
            key={index}
            className={`font-medium ${dim ? '' : 'text-fg'}`}
          >
            {part.text}
          </b>
        ) : (
          part.text
        ),
      )}
    </span>
  )
}
