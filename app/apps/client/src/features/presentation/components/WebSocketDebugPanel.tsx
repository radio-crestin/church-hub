import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isTunnelAddress } from '~/service/api-url'
import { getLastAppliedUpdatedAt } from '../hooks/usePresentationControls'
import { usePresentationState } from '../hooks/usePresentationState'
import { useSocketDebugInfo } from '../socket/socketStore'

/** The socket's state, for debug mode: it re-renders on every message. */
export function WebSocketDebugPanel() {
  const debugInfo = useSocketDebugInfo()
  const { t } = useTranslation('presentation')
  const { data: presentationState } = usePresentationState()
  const [lastAppliedAt, setLastAppliedAt] = useState(0)

  // Update lastAppliedAt periodically
  useEffect(() => {
    const interval = setInterval(() => {
      setLastAppliedAt(getLastAppliedUpdatedAt())
    }, 500)
    return () => clearInterval(interval)
  }, [])

  const statusColor = {
    connected: 'bg-ok',
    connecting: 'bg-warning',
    disconnected: 'bg-danger',
    error: 'bg-danger-fill',
  }[debugInfo.status]

  const formatTime = (timestamp: number | null) => {
    if (!timestamp) return '-'
    const date = new Date(timestamp)
    return date.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    })
  }

  const address =
    debugInfo.url && !isTunnelAddress(debugInfo.url) ? debugInfo.url : '-'

  const formatTimestamp = (timestamp: number | null) => {
    if (!timestamp) return '-'
    return timestamp.toString()
  }

  // Get current slide index from presentation state
  const currentSlideIndex =
    presentationState?.temporaryContent?.type === 'song'
      ? presentationState.temporaryContent.data.currentSlideIndex
      : null

  return (
    <div className="dark fixed bottom-2 right-2 z-50 bg-black/90 text-white text-xs font-mono p-3 rounded-lg shadow-lg max-w-sm">
      <div className="flex items-center gap-2 mb-2 border-b border-white/15 pb-2">
        <div className={`w-2 h-2 rounded-full ${statusColor}`} />
        <span className="font-bold">{t('diagnostics.title')}</span>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between gap-4">
          <span className="text-fg-hint">{t('diagnostics.status')}</span>
          <span className="text-right">
            {t(`diagnostics.${debugInfo.status}`)}
          </span>
        </div>

        <div className="flex justify-between gap-4">
          <span className="text-fg-hint">{t('diagnostics.address')}</span>
          <span className="text-right truncate max-w-[180px]">{address}</span>
        </div>

        <div className="flex justify-between gap-4">
          <span className="text-fg-hint">{t('diagnostics.messages')}</span>
          <span className="text-right">{debugInfo.messageCount}</span>
        </div>

        <div className="flex justify-between gap-4">
          <span className="text-fg-hint">{t('diagnostics.updates')}</span>
          <span className="text-right">{debugInfo.presentationStateCount}</span>
        </div>

        <div className="flex justify-between gap-4">
          <span className="text-fg-hint">{t('diagnostics.blocked')}</span>
          <span
            className={`text-right ${debugInfo.staleMessagesBlocked > 0 ? 'text-warning' : ''}`}
          >
            {debugInfo.staleMessagesBlocked}
          </span>
        </div>

        <div className="flex justify-between gap-4">
          <span className="text-fg-hint">{t('diagnostics.last')}</span>
          <span className="text-right">
            {formatTime(debugInfo.lastMessageAt)}
          </span>
        </div>

        <div className="border-t border-white/15 pt-1 mt-1">
          <div className="flex justify-between gap-4">
            <span className="text-fg-hint">{t('diagnostics.receivedAt')}</span>
            <span className="text-right text-[10px]">
              {formatTimestamp(debugInfo.lastPresentationUpdatedAt)}
            </span>
          </div>

          <div className="flex justify-between gap-4">
            <span className="text-fg-hint">{t('diagnostics.applied')}</span>
            <span className="text-right text-[10px]">
              {formatTimestamp(lastAppliedAt)}
            </span>
          </div>

          <div className="flex justify-between gap-4">
            <span className="text-fg-hint">{t('diagnostics.local')}</span>
            <span className="text-right text-[10px]">
              {formatTimestamp(presentationState?.updatedAt ?? null)}
            </span>
          </div>
        </div>

        <div className="border-t border-white/15 pt-1 mt-1">
          <div className="flex justify-between gap-4">
            <span className="text-fg-hint">
              {t('diagnostics.receivedSlide')}
            </span>
            <span className="text-right">
              {debugInfo.lastSlideIndex !== null
                ? debugInfo.lastSlideIndex
                : '-'}
            </span>
          </div>

          <div className="flex justify-between gap-4">
            <span className="text-fg-hint">{t('diagnostics.localSlide')}</span>
            <span className="text-right">
              {currentSlideIndex !== null ? currentSlideIndex : '-'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
