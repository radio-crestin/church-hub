import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { getSlideTemplate, getSlideTemplates } from '../service/slideTemplates'

export const slideTemplatesQueryKey = ['slide-templates'] as const

export function slideTemplateQueryKey(id: number) {
  return [...slideTemplatesQueryKey, id] as const
}

export function useSlideTemplates() {
  return useQuery({
    queryKey: slideTemplatesQueryKey,
    queryFn: getSlideTemplates,
  })
}

/**
 * One template with its usage; nothing is fetched for a null id. With
 * `keepPrevious`, the last one stays while another id's loads.
 */
export function useSlideTemplate(
  id: number | null | undefined,
  { keepPrevious = false } = {},
) {
  return useQuery({
    queryKey: slideTemplateQueryKey(id ?? 0),
    queryFn: () => getSlideTemplate(id as number),
    enabled: id != null,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
  })
}
