/** One new message, as the system shows it. */
export interface SystemNotice {
  /** Its room: a newer message of the room replaces the older notice. */
  roomId: number
  title: string
  body: string
  silent: boolean
  onClick: () => void
}
