import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// The slides' fonts, as the projector has them (router.tsx does the same).
import '~/features/presentation/utils/bundledFonts'

import { presentationStateQueryKey } from '~/features/presentation/hooks/usePresentationState'
import { ShareStreamSourceContext } from '~/features/presentation/screen-share'
import { slideTemplateQueryKey } from '~/features/slide-templates/hooks/useSlideTemplates'
import { answerFromFrame } from './answerFromFrame'
import {
  createViewerFeed,
  type FeedState,
  type ViewerFeed,
} from './createViewerFeed'
import { FullscreenButton } from './FullscreenButton'
import { canFullscreen } from './fullscreen'
import { LayoutToggle } from './LayoutToggle'
import type { WatchTarget } from './parseWatchUrl'
import { SharedScreenStage } from './SharedScreenStage'
import type { ViewerFrame } from './toFrame'
import { useViewerLayout } from './useViewerLayout'
import { useWakeLock } from './useWakeLock'
import { ViewerControls } from './ViewerControls'
import { ViewerNotice } from './ViewerNotice'
import { ViewerStatus } from './ViewerStatus'
import { type WatchVideoBlock, watchVideoSource } from './watchVideoSource'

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

function useFeed(target: WatchTarget) {
  const [state, setState] = useState<FeedState | null>(null)
  const feedRef = useRef<ViewerFeed | null>(null)
  const [block, setBlock] = useState<WatchVideoBlock>(null)
  const videoSource = useMemo(
    () =>
      watchVideoSource(() => feedRef.current?.openVideo() ?? null, setBlock),
    [],
  )
  useEffect(() => {
    const feed = createViewerFeed(target, (next) => {
      if (next.frame) deliver(next.frame)
      setState(next)
    })
    feedRef.current = feed
    return () => {
      feedRef.current = null
      feed.stop()
    }
  }, [target])
  // Through the relay the video can't come, whatever the last try said.
  const videoBlock = state?.via === 'direct' ? block : 'notDirect'
  return { state, videoSource, videoBlock }
}

function Viewer({
  target,
  exitButton,
}: {
  target: WatchTarget
  exitButton?: ReactNode
}) {
  const { state, videoSource, videoBlock } = useFeed(target)
  const { canFit, layout, choose } = useViewerLayout()
  const rootRef = useRef<HTMLDivElement>(null)
  useWakeLock(state?.status !== 'ended')

  if (state?.status === 'ended') {
    return (
      <ViewerNotice
        title="ended"
        hint={state.endReason === 'expired' ? 'expiredHint' : 'revokedHint'}
        exitButton={exitButton}
      />
    )
  }
  return (
    <div
      ref={rootRef}
      className="fixed inset-0 bg-black"
      data-testid="shared-screen-viewer"
      data-via={state?.via ?? ''}
    >
      {state?.frame && (
        <ShareStreamSourceContext.Provider value={videoSource}>
          <SharedScreenStage
            frame={state.frame}
            videoBlock={videoBlock}
            layout={layout}
          />
        </ShareStreamSourceContext.Provider>
      )}
      {(!state?.frame || state.status === 'reconnecting') && (
        <ViewerStatus
          status={
            state?.status === 'reconnecting' ? 'reconnecting' : 'connecting'
          }
        />
      )}
      {(exitButton || canFit || canFullscreen()) && (
        <ViewerControls>
          {exitButton}
          {canFit && <LayoutToggle layout={layout} onChoose={choose} />}
          <FullscreenButton target={rootRef} />
        </ViewerControls>
      )}
    </div>
  )
}

/**
 * The page a shared screen's link opens (T-3028), for anyone, with no
 * account: that one screen, live and full window, and nothing else. In the
 * phone app, `exitButton` is the way back to it.
 */
export function SharedScreenViewer({
  target,
  exitButton,
}: {
  target: WatchTarget | 'invalid'
  exitButton?: ReactNode
}) {
  const { t } = useTranslation('publicApp')
  useEffect(() => {
    document.title = `${t('watch.title')} · ${t('appName')}`
  }, [t])
  if (target === 'invalid') {
    return (
      <ViewerNotice
        title="invalid"
        hint="invalidHint"
        exitButton={exitButton}
      />
    )
  }
  return (
    <QueryClientProvider client={queryClient}>
      <Viewer target={target} exitButton={exitButton} />
    </QueryClientProvider>
  )
}
