import type { SystemNotice } from './systemNotice'

/** Through the browser's Notification API; a click comes back to this tab. */
export function showBrowserNotification(notice: SystemNotice): void {
  const notification = new Notification(notice.title, {
    body: notice.body,
    tag: `church-hub-chat-${notice.roomId}`,
    silent: notice.silent,
  })
  notification.onclick = () => {
    window.focus()
    notice.onClick()
    notification.close()
  }
}
