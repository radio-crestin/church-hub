import { z } from 'zod'

/** The most an agent-made component's source and data may weigh. */
export const CUSTOM_UI_MAX_CHARS = 20_000
export const CUSTOM_UI_DATA_MAX_CHARS = 20_000

export const customUiSchema = z.object({
  type: z.literal('custom'),
  title: z
    .string()
    .min(1)
    .max(80)
    .describe("Said to screen readers and shown if it can't render"),
  tsx: z
    .string()
    .min(1)
    .max(CUSTOM_UI_MAX_CHARS)
    .describe(
      'One React component (TSX) exported as default: `export default function App({ data }) { … }`. Tailwind classes with the design tokens only (bg-panel, bg-field, text-fg, text-fg-hint, border-line, bg-primary…); imports only react. Call churchHub.answer(value) to answer the question.',
    ),
  data: z
    .unknown()
    .optional()
    .refine(
      (data) => JSON.stringify(data ?? null).length <= CUSTOM_UI_DATA_MAX_CHARS,
      {
        message: `data is at most ${CUSTOM_UI_DATA_MAX_CHARS} characters of JSON`,
      },
    )
    .describe('JSON the component gets as its `data` prop'),
})
