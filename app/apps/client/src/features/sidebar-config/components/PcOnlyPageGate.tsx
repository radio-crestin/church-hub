import { useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import {
  ChurchPcPageState,
  hasChurchPc,
  RemoteControlNotice,
} from '~/features/app-runtime'
import { useCloudChatStatus } from '~/features/chat-cloud'
import { isSimulatedInDemo } from '~/features/demo'
import { useIsPhone } from '~/hooks/useIsPhone'
import { PageHeader } from '~/ui/page'
import { BUILTIN_ITEMS } from '../constants'
import { pcOnlyPageAt } from '../utils/pcOnlyPages'

function PageWithNotice({
  text,
  children,
}: {
  text: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 has-[[data-fits-page]]:h-full lg:h-full">
      <RemoteControlNotice text={text} />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}

/**
 * A page that runs on the church computer (Live Stream, Music, …). The web
 * app connected to the computer shows it with a line saying the computer
 * does the work; with no computer behind the app (the web app's computer
 * off, a guest on the web or a phone), what the page needs instead. The
 * demo runs some itself (Mixing on the demo mixer; Music and Live stream
 * on stand-ins, with a line saying what is simulated).
 */
export function PcOnlyPageGate({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation(['common', 'sidebar'])
  const { pathname } = useLocation()
  const pageId = pcOnlyPageAt(pathname)
  const cloudChat = useCloudChatStatus()
  const isPhone = useIsPhone()

  if (!pageId) return <>{children}</>
  if (isSimulatedInDemo(pageId)) {
    const demoNotice = `churchPc.demo.${pageId}`
    if (!i18n.exists(demoNotice, { ns: 'common' })) return <>{children}</>
    return <PageWithNotice text={t(demoNotice)}>{children}</PageWithNotice>
  }
  if (!hasChurchPc()) {
    // With the computer off, the chat goes on through the church's cloud
    // log (asked once on a device's first start).
    if (pageId === 'chat' && cloudChat === 'checking') return null
    if (pageId === 'chat' && cloudChat === 'on') {
      return (
        <PageWithNotice text={t('churchPc.cloudChat')}>
          {children}
        </PageWithNotice>
      )
    }
    return (
      <>
        {isPhone && <PageHeader title={t(BUILTIN_ITEMS[pageId].labelKey)} />}
        <ChurchPcPageState reason={t(`churchPc.reasons.${pageId}`)} />
      </>
    )
  }
  if (!isWebApp) return <>{children}</>
  return (
    <PageWithNotice text={t(`churchPc.remoteControl.${pageId}`)}>
      {children}
    </PageWithNotice>
  )
}
