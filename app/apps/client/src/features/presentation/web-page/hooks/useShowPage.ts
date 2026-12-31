import { useWebPageActions } from './useWebPageActions'
import type { OpenWebPage } from '../types'

/** Puts the page on the screens; asked for while it loads, as soon as it can. */
export function useShowPage(page: OpenWebPage) {
  const { act } = useWebPageActions()
  return {
    show: () => act.mutate({ id: page.id, action: 'show' }),
    isBusy: act.isPending || page.isWaiting,
  }
}
