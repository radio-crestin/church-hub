import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { WEB_PAGES_QUERY_KEY } from './useWebPages'
import {
  actOnWebPage,
  openWebPage,
  type WebPageAction,
  WebPageRefusedError,
} from '../service/webPagesApi'
import { askWhenToShow, workOnWebPage } from '../store/workedWebPage'
import type { WebPages } from '../types'

/** Opens pages and acts on them; what goes wrong is said in a toast. */
export function useWebPageActions() {
  const { t } = useTranslation('presentation')
  const { showToast } = useToast()
  const client = useQueryClient()
  const refresh = () =>
    client.invalidateQueries({ queryKey: WEB_PAGES_QUERY_KEY })
  const onError = (error: Error) =>
    showToast(
      error instanceof WebPageRefusedError
        ? t(`webPage.errors.${error.reason}`)
        : t('webPage.errors.failed'),
      'error',
    )

  const open = useMutation({
    mutationFn: openWebPage,
    onSuccess: (page) => {
      // Known at once: until the list comes, the preview would show the screens.
      client.setQueryData<WebPages>(WEB_PAGES_QUERY_KEY, (now) =>
        now?.pages.some(({ id }) => id === page.id)
          ? now
          : now && { ...now, pages: [...now.pages, page] },
      )
      askWhenToShow(page.id)
      return refresh()
    },
    onError,
  })
  const act = useMutation({
    mutationFn: ({ id, ...action }: { id: string } & WebPageAction) =>
      actOnWebPage(id, action),
    onSuccess: (_, { action }) => {
      if (action === 'close') workOnWebPage(null)
      return refresh()
    },
    onError,
  })
  return { open, act }
}
