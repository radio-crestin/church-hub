import { chatRequest } from '~/features/chat/service/chatRequest'

/**
 * The `ck` value of the pairing QR code that signs a device in as
 * `userId`, as the PC decides it: its current chat key alone (the phone
 * gets the older ones when it connects), or null for a user who may not
 * chat.
 */
export async function fetchChatKeyParam(
  userId: number,
): Promise<string | null> {
  const { ck } = await chatRequest<{ ck: string | null }>(
    'GET',
    `/api/chat/keys/pairing/${userId}`,
    200,
  )
  return ck
}
