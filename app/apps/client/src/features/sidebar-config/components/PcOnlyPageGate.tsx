import { useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import {
  ChurchPcPageState,
  hasChurchPc,
  RemoteControlNotice,
} from '~/features/app-runtime'
import { isSimulatedInDemo } from '~/features/demo'
import { pcOnlyPageAt } from '../utils/pcOnlyPages'

/**
 * A page that runs on the church computer (Live Stream, Music, …). The web
 * app connected to the computer shows it with a line saying the computer
 * does the work; with no computer behind the app (the web app's computer
 * off, a guest on the web or a phone), what the page needs instead. The
 * landing's demo runs some itself (Mixing, on the demo mixer).
 */
export function PcOnlyPageGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const pageId = pcOnlyPageAt(pathname)

  if (!pageId || isSimulatedInDemo(pageId)) return <>{children}</>
  if (!hasChurchPc()) {
    return <ChurchPcPageState reason={t(`churchPc.reasons.${pageId}`)} />
  }
  if (!isWebApp) return <>{children}</>
  return (
    <div className="flex flex-col gap-3 lg:h-full">
      <RemoteControlNotice text={t(`churchPc.remoteControl.${pageId}`)} />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}
