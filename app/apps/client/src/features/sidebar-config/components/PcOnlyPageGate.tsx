import { useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import {
  ChurchPcPageState,
  hasChurchPc,
  RemoteControlNotice,
} from '~/features/app-runtime'
import { pcOnlyPageAt } from '../utils/pcOnlyPages'

/**
 * A page that runs on the church computer (Live Stream, Music, …). The web
 * app connected to the computer shows it with a line saying the computer
 * does the work; with the computer off, what the page needs and a way to
 * reach the computer again.
 */
export function PcOnlyPageGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const pageId = pcOnlyPageAt(pathname)

  if (!pageId || !isWebApp) return <>{children}</>
  if (!hasChurchPc()) {
    return <ChurchPcPageState reason={t(`churchPc.reasons.${pageId}`)} />
  }
  return (
    <div className="flex flex-col gap-3 lg:h-full">
      <RemoteControlNotice text={t(`churchPc.remoteControl.${pageId}`)} />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}
