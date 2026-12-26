import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import {
  useCreateSlideTemplate,
  useSaveSlideTemplate,
  useSetSceneTemplate,
} from '~/features/slide-templates/hooks/useSlideTemplateMutations'
import {
  slideTemplateQueryKey,
  slideTemplatesQueryKey,
} from '~/features/slide-templates/hooks/useSlideTemplates'
import { getSlideTemplate } from '~/features/slide-templates/service/slideTemplates'
import type { SlideTemplate } from '~/features/slide-templates/types'
import { templateDisplayName } from '~/features/slide-templates/utils/templateDisplayName'
import { toTemplateDesign } from '../../components/screen-editor/toTemplateDesign'
import { useBatchUpdateScreenConfig } from '../../hooks/useBatchUpdateScreenConfig'
import type { ScreenWithConfigs } from '../../types'
import type { ThemeSource } from '../types'
import { chooseThemeForContent } from '../utils/chooseThemeForContent'
import { themeHolderOf } from '../utils/themeHolderOf'

/**
 * Saves the design where the screen takes it from. A built-in theme is never
 * changed: its copy is, chosen in its place where the theme was chosen (the
 * server does so for a screen's own). Returns the source to go on with.
 */
export function useSaveEditedTheme() {
  const { t } = useTranslation('presentation')
  const queryClient = useQueryClient()
  const saveOwn = useBatchUpdateScreenConfig()
  const createTemplate = useCreateSlideTemplate()
  const saveTemplate = useSaveSlideTemplate()
  const setSceneTemplate = useSetSceneTemplate()

  return async (
    edited: ScreenWithConfigs,
    template: SlideTemplate,
    source: ThemeSource,
  ): Promise<ThemeSource> => {
    if (source.kind === 'own') {
      await saveOwn.mutateAsync({
        screenId: edited.id,
        globalSettings: edited.globalSettings,
        contentConfigs: edited.contentConfigs,
        nextSlideConfig: edited.nextSlideConfig,
        width: edited.width,
        height: edited.height,
      })
      return source
    }
    const input = toTemplateDesign(edited)
    if (!template.bundledKey) {
      await saveTemplate.mutateAsync({ id: template.id, input })
      return source
    }

    const copy = await createTemplate.mutateAsync({
      name: t('templates.copyName', { name: templateDisplayName(template, t) }),
      fromId: template.id,
    })
    await saveTemplate.mutateAsync({ id: copy.id, input })
    if (source.kind === 'scene') {
      await setSceneTemplate.mutateAsync({
        screenId: edited.id,
        obsSceneName: source.obsSceneName,
        templateId: copy.id,
      })
    } else {
      const holder = themeHolderOf(source.content)
      if (!holder) throw new Error('Nothing keeps the theme of this content')
      await chooseThemeForContent(holder, template.id, copy.id)
      if (holder.kind === 'schedule') {
        void queryClient.invalidateQueries({ queryKey: ['schedule'] })
      }
    }
    await queryClient.invalidateQueries({ queryKey: slideTemplatesQueryKey })
    await queryClient.prefetchQuery({
      queryKey: slideTemplateQueryKey(copy.id),
      queryFn: () => getSlideTemplate(copy.id),
    })
    return { ...source, templateId: copy.id }
  }
}
