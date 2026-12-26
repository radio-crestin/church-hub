import React from 'react'
import ReactDOM from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'

import { followSystemTheme } from '~/features/public-app/utils/followSystemTheme'
import {
  hideLoadingScreen,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
import { installTooltips } from '~/ui/tooltip'
import type { GuestChatLink } from './chatLinkUrl'
import { createGuestI18n } from './createGuestI18n'
import { reachGuestServer } from './reachGuestServer'
import { GuestChatPage } from '../components/GuestChatPage'
import { GuestNotice } from '../components/GuestNotice'

/**
 * A chat room's secret link was opened: the guest page alone, never the
 * app (no account, no other room, nothing else of the church's).
 */
export async function startGuestChat(link: GuestChatLink): Promise<void> {
  followSystemTheme()
  const i18n = await createGuestI18n()
  updateLoadingMessage(i18n.t('guest.reaching'))
  const server = await reachGuestServer(link)
  hideLoadingScreen()
  const root = document.getElementById('app')
  if (!root) return
  installTooltips()
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <I18nextProvider i18n={i18n}>
        {server ? (
          <GuestChatPage server={server} />
        ) : (
          <main className="flex h-dvh flex-col bg-app text-fg">
            <GuestNotice kind="unreachable" />
          </main>
        )}
      </I18nextProvider>
    </React.StrictMode>,
  )
}
