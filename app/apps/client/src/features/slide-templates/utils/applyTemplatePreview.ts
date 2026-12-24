import type { QueryClient } from '@tanstack/react-query'

import { screensQueryKey } from '~/features/presentation/hooks/useScreens'
import type { ScreenWithConfigs } from '~/features/presentation/types'
import { reloadQueries } from '~/features/presentation/utils/reloadQueries'
import { applyTemplate } from './applyTemplate'
import {
  slideTemplateQueryKey,
  slideTemplatesQueryKey,
} from '../hooks/useSlideTemplates'
import type { SlideTemplate } from '../types'

export type TemplateDesign = Pick<
  SlideTemplate,
  'width' | 'height' | 'layouts' | 'globalSettings' | 'nextSlide'
>

/**
 * Another window is editing a template: every screen drawing with it here
 * shows the unsaved design. `null` (editing ended) loads the saved one again.
 * `screenId`: only that screen shows it, as saving will give it its own copy.
 */
export function applyTemplatePreview(
  queryClient: QueryClient,
  templateId: number,
  design: TemplateDesign | null,
  screenId?: number,
): void {
  if (!design) {
    reloadQueries(queryClient, slideTemplatesQueryKey)
    reloadQueries(queryClient, screensQueryKey)
    return
  }
  if (screenId === undefined) {
    queryClient.setQueryData<SlideTemplate>(
      slideTemplateQueryKey(templateId),
      (template) => template && { ...template, ...design },
    )
  }
  for (const [key, screen] of queryClient.getQueriesData<ScreenWithConfigs>({
    queryKey: screensQueryKey,
  })) {
    // The list holds plain screens; each screen's own query has its layouts.
    if (!screen || Array.isArray(screen) || screen.templateId !== templateId) {
      continue
    }
    if (screenId !== undefined && screen.id !== screenId) continue
    queryClient.setQueryData(
      key,
      applyTemplate(screen, { id: templateId, ...design }),
    )
  }
}
