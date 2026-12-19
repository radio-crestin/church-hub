import { readCloudChat } from './cloudChatStore'

/** Whether this device chats through the cloud log now (the PC is off and cloud chat is on). */
export const usesCloudChat = (): boolean => readCloudChat().status === 'on'
