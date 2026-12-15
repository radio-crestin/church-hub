import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import {
  ScreenRenderer,
  useWebSocket,
  WebSocketDebugPanel,
} from '~/features/presentation'
import { useLiveProgramNavigation } from '~/features/schedules'
import { useDebugMode } from '~/hooks/useDebugMode'

interface ScreenSearch {
  /** Opened on someone's own device to follow it (OpenScreenMenu): no controls. */
  watch?: boolean
}

export const Route = createFileRoute('/screen/$screenId')({
  validateSearch: (search: Record<string, unknown>): ScreenSearch =>
    search.watch === true || search.watch === 'true' ? { watch: true } : {},
  component: ScreenPage,
})

function ScreenPage() {
  const { t } = useTranslation('presentation')
  const { screenId } = Route.useParams()
  const { watch = false } = Route.useSearch()
  const id = Number.parseInt(screenId, 10)
  const { isDebugMode } = useDebugMode()
  const { debugInfo } = useWebSocket()
  // The projection window runs none of the control window's layout, so the
  // program its arrows walk is looked up here, as the control window's own
  // keyboard fallback does (AppLayout).
  const liveProgram = useLiveProgramNavigation()

  if (Number.isNaN(id) || id <= 0) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-black text-white">
        <p>{t('displayControls.invalid')}</p>
      </div>
    )
  }

  return (
    <>
      <ScreenRenderer
        screenId={id}
        liveProgram={liveProgram}
        watchOnly={watch}
      />
      {isDebugMode && <WebSocketDebugPanel debugInfo={debugInfo} />}
    </>
  )
}
