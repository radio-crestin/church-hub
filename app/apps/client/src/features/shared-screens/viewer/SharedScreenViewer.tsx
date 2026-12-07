import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

// The slides' fonts, as the projector has them (router.tsx does the same).
import '~/features/presentation/utils/bundledFonts'

import { presentationStateQueryKey } from '~/features/presentation/hooks/usePresentationState'
import { slideTemplateQueryKey } from '~/features/slide-templates/hooks/useSlideTemplates'
import { answerFromFrame } from './answerFromFrame'
import { createViewerFeed, type FeedState } from './createViewerFeed'
import { FullscreenButton } from './FullscreenButton'
import type { WatchTarget } from './parseWatchUrl'
import { SharedScreenStage } from './SharedScreenStage'
import type { ViewerFrame } from './toFrame'
import { useWakeLock } from './useWakeLock'
import { ViewerNotice } from './ViewerNotice'
import { ViewerStatus } from './ViewerStatus'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})

/** Hands a frame to the drawing hooks at once, not at their next poll. */
function deliver(frame: ViewerFrame) {
  answerFromFrame(frame)
  queryClient.setQueryData(presentationStateQueryKey, frame.presentation)
  for (const template of frame.templates) {
    queryClient.setQueryData(slideTemplateQueryKey(template.id), template)
  }
}

function useFeed(target: WatchTarget): FeedState | null {
  const [state, setState] = useState<FeedState | null>(null)
  useEffect(() => {
    const feed = createViewerFeed(target, (next) => {
      if (next.frame) deliver(next.frame)
      setState(next)
    })
    return feed.stop
  }, [target])
  return state
}

function Viewer({ target }: { target: WatchTarget }) {
  const state = useFeed(target)
  useWakeLock(state?.status !== 'ended')

  if (state?.status === 'ended') {
    return (
      <ViewerNotice
        title="ended"
        hint={state.endReason === 'expired' ? 'expiredHint' : 'revokedHint'}
      />
    )
  }
  return (
    <div
      className="fixed inset-0 bg-black"
      data-testid="shared-screen-viewer"
      data-via={state?.via ?? ''}
    >
      {state?.frame && <SharedScreenStage frame={state.frame} />}
      {(!state?.frame || state.status === 'reconnecting') && (
        <ViewerStatus
          status={
            state?.status === 'reconnecting' ? 'reconnecting' : 'connecting'
          }
        />
      )}
      <FullscreenButton />
    </div>
  )
}

/**
 * The page a shared screen's link opens (T-3028), for anyone, with no
 * account: that one screen, live and full window, and nothing else.
 */
export function SharedScreenViewer({
  target,
}: {
  target: WatchTarget | 'invalid'
}) {
  const { t } = useTranslation('publicApp')
  useEffect(() => {
    document.title = `${t('watch.title')} · ${t('appName')}`
  }, [t])
  if (target === 'invalid') {
    return <ViewerNotice title="invalid" hint="invalidHint" />
  }
  return (
    <QueryClientProvider client={queryClient}>
      <Viewer target={target} />
    </QueryClientProvider>
  )
}
