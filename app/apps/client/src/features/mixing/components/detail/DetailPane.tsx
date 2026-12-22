import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { StripClipboard } from './copy-strip/StripClipboard'
import { DeviceChain } from './DeviceChain'
import type { ParamWrite } from './paramWrite'
import { StripMemory } from '../../agents/components/memory/StripMemory'
import { StripNotes } from '../../agents/components/notes/StripNotes'
import { MIX_PARAMS_QUERY_KEY } from '../../constants'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixWriter } from '../../hooks/useMixWriter'
import { useTargetParams } from '../../hooks/useTargetParams'
import { MeterStripContext } from '../../meters/context/MeterStripContext'
import { FxReturnRack } from '../../routing-fx/effects/FxReturnRack'
import type { MixParamInfo, StripTarget } from '../../types'
import { allStrips } from '../../utils/allStrips'
import { deviceChain } from '../../utils/deviceChain'
import { mixTargetKey } from '../../utils/mixValueKey'
import { stripTarget } from '../../utils/stripTarget'
import { targetLabel } from '../../utils/targetLabel'

interface DetailPaneProps {
  /** The selected strip; null when none is. */
  target: StripTarget | null
  /** Controls are frozen: no control permission, or the mixer isn't answering. */
  disabled?: boolean
}

function Message({ children, testId }: { children: string; testId: string }) {
  return (
    <p
      data-testid={testId}
      className="flex flex-1 items-center justify-center text-balance p-4 text-center text-sm text-fg-hint"
    >
      {children}
    </p>
  )
}

/**
 * The Detail pane (docs/design/mixing.md "Devices"): the selected strip's
 * processing as a chain of devices in signal order. A drag on any of its
 * controls is one change in the log.
 */
export function DetailPane({ target, disabled }: DetailPaneProps) {
  const { t } = useTranslation('mixing')
  const queryClient = useQueryClient()
  const { mix } = useMixingConsole()
  const params = useTargetParams(target)
  const write = useMixWriter()
  const blockKey = target ? mixTargetKey(target) : ''
  // The strip the devices' meters and the analyser measure; a DCA has none. Each meter watches what it draws.
  const meterStrip =
    mix && target
      ? (allStrips(mix).find(
          (strip) =>
            strip.kind !== 'dca' &&
            mixTargetKey(stripTarget(strip)) === blockKey,
        )?.id ?? null)
      : null

  const onWrite = useCallback<ParamWrite>(
    (info, value, end) => {
      // A channel's sends and preamp are blocks of their own: show the new value in this block's list too.
      const key = mixTargetKey(info.target)
      if (key !== blockKey) {
        queryClient.setQueryData<MixParamInfo[]>(
          [...MIX_PARAMS_QUERY_KEY, blockKey],
          (list) =>
            list?.map((current) =>
              current.address === info.address
                ? { ...current, value }
                : current,
            ),
        )
      }
      write({ target: info.target, param: info.param, value }, end)
    },
    [blockKey, queryClient, write],
  )

  if (!target) {
    return (
      <Message testId="mixing-detail-empty">{t('detail.noSelection')}</Message>
    )
  }
  const name = targetLabel(target, mix, t)
  const devices = deviceChain(params.data ?? [])

  return (
    <div
      data-testid="mixing-detail"
      data-target={blockKey}
      className="flex h-full min-h-0 flex-col gap-3 p-3 @2xl:flex-row"
    >
      <div className="flex min-h-0 min-w-0 flex-col gap-2 @max-2xl:shrink-0 @2xl:flex-1">
        {target.kind !== 'dca' && (
          <StripClipboard target={target} name={name} disabled={disabled} />
        )}
        {params.isLoading ? (
          <Message testId="mixing-detail-loading">
            {t('detail.loading')}
          </Message>
        ) : params.isError ? (
          <Message testId="mixing-detail-error">
            {t('detail.unavailable')}
          </Message>
        ) : devices.length === 0 ? (
          <Message testId="mixing-detail-no-processing">
            {t('detail.noProcessing', { name })}
          </Message>
        ) : (
          <MeterStripContext.Provider value={meterStrip}>
            <DeviceChain
              devices={devices}
              disabled={disabled}
              onWrite={onWrite}
            />
          </MeterStripContext.Provider>
        )}
        {/* An FX return brings an effect back: that effect, every setting. */}
        <FxReturnRack strip={target} disabled={disabled} />
      </div>
      {/* What was heard on this strip, and what the console's memory says about it. */}
      <aside className="flex shrink-0 flex-col gap-4 border-line @max-2xl:border-t @max-2xl:pt-3 @2xl:w-72 @2xl:overflow-y-auto @2xl:border-l @2xl:pl-3 scrollbar-thin">
        <StripNotes stripKey={blockKey} name={name} />
        <StripMemory name={name} />
      </aside>
    </div>
  )
}
