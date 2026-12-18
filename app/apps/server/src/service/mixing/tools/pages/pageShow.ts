import { z } from 'zod'

import { pageIdInput, pageSourceFields } from './pageInputs'
import { toPageSource } from './toPageSource'
import { defineTool } from '../../mcp/defineTool'
import { pageSummary, savePage } from '../../pages'

export const pageShowTool = defineTool({
  name: 'page_show',
  description:
    "Show the person a page in Church Hub's Mixing: charts, tables, a comparison, a plan, an analysis. Prefer it to long text for anything visual or with numbers. " +
    "jsx: a component, `export default function App({ data }) { … }`, hooks from `import { useState } from 'react'` (Preact stands in for React: useState, useEffect, useMemo, useRef, useCallback, useReducer…); no other imports, and no Tailwind: style with plain CSS (`style` props or a <style>), using Church Hub's variables (var(--ch-fg), --ch-fg-hint, --ch-panel, --ch-field, --ch-line, --ch-primary…), which follow the app's light or dark theme; body, headings, tables, buttons and code are already styled. Draw charts with SVG or canvas. " +
    'html: a page or a fragment. data: JSON, the data prop, churchHub.data and window.DATA: keep numbers in data, not in the code. ' +
    "The page has no network (a strict CSP): to read the console live, call churchHub.read('state') (any GET under /api/mixing/, as JSON) or make it live with page_live_start and listen with churchHub.on(name, fn) / churchHub.useLive(name, initial) ('levels', 'state', 'changes', 'data'). " +
    'Pass id to update a page in place (a new version: the app reloads it, its errors are cleared) instead of making another. ' +
    "After showing it, check page_list or page_read for errors (what failed as the app showed it). open and keep are accepted for AI Mixing's callers and change nothing: the page always shows in the app and stays until deleted. Never touches the console.",
  input: z.object({
    ...pageSourceFields,
    id: pageIdInput
      .optional()
      .describe(
        'Update this page (from page_show or page_list) instead of making a new one',
      ),
    open: z
      .enum(['panel', 'browser', 'both'])
      .optional()
      .describe('Ignored: the page always shows in the app'),
    keep: z
      .enum(['mixer', 'room'])
      .optional()
      .describe('Ignored: every page is kept until deleted'),
  }),
  permission: 'mixing.control',
  run: (input, caller) =>
    pageSummary(
      savePage(toPageSource(input), {
        id: input.id,
        author: { kind: caller.kind, agent: caller.agent },
        shown: true,
      }),
    ),
})
