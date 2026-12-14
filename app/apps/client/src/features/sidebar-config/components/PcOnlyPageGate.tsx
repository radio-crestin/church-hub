import { useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import {
  ChurchPcPageState,
  getAppRuntime,
  hasChurchPc,
  RemoteControlNotice,
} from '~/features/app-runtime'
import { pcOnlyPageAt, simulatedInDemo } from '../utils/pcOnlyPages'

function PageWithNotice({
  text,
  children,
}: {
  text: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 lg:h-full">
      <RemoteControlNotice text={text} />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}

/**
 * A page that runs on the church computer (Live Stream, Music, …). The web
 * app connected to the computer shows it with a line saying the computer
 * does the work; the demo shows its music and live stream on stand-ins,
 * with a line saying so; with no computer behind the app (the web app's
 * computer off, a guest on the web or a phone), what the page needs instead.
 */
export function PcOnlyPageGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const pageId = pcOnlyPageAt(pathname)

  if (!pageId) return <>{children}</>
  if (getAppRuntime() === 'demo' && simulatedInDemo(pageId)) {
    return (
      <PageWithNotice text={t(`churchPc.demo.${pageId}`)}>
        {children}
      </PageWithNotice>
    )
  }
  if (!hasChurchPc()) {
    return <ChurchPcPageState reason={t(`churchPc.reasons.${pageId}`)} />
  }
  if (!isWebApp) return <>{children}</>
  return (
    <PageWithNotice text={t(`churchPc.remoteControl.${pageId}`)}>
      {children}
    </PageWithNotice>
  )
}
