import { z } from 'zod'

import { PAGE_ID } from '../../pages'

export const pageIdInput = z
  .string()
  .regex(PAGE_ID)
  .describe('A page id from page_show or page_list')

/** A page as an agent writes it: page_show and page_render. */
export const pageSourceFields = {
  title: z
    .string()
    .min(1)
    .max(120)
    .describe("Shown above the page and as the frame's title"),
  jsx: z
    .string()
    .max(1_000_000)
    .optional()
    .describe(
      'A component (JSX/TSX) exported as default, or a function named App',
    ),
  html: z
    .string()
    .max(12_000_000)
    .optional()
    .describe('An HTML page or fragment, instead of jsx'),
  data: z
    .unknown()
    .optional()
    .describe(
      'JSON the page reads: churchHub.data, window.DATA, the data prop of a JSX page',
    ),
  kit: z
    .boolean()
    .optional()
    .describe(
      "html only: false leaves the page's own look (no Church Hub stylesheet, no Preact); the CSP and churchHub are always added",
    ),
}
