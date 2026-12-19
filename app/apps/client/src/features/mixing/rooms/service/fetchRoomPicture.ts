import { getApiUrl } from '~/config'
import { apiFetch } from '~/utils/apiFetch'
import { getAuthHeaders } from '~/utils/getAuthHeaders'

/**
 * A room picture as a JPEG blob (room_read_image's REST twin answers with the
 * image itself, not JSON), its longest side at most maxSize pixels.
 */
export async function fetchRoomPicture(
  roomId: string,
  pictureId: string,
  maxSize: number,
): Promise<Blob> {
  const res = await apiFetch(
    `${getApiUrl() ?? window.location.origin}/api/mixing/tools/room_read_image`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ roomId, pictureId, maxSize }),
    },
  )
  if (!res.ok) throw new Error(`room_read_image: HTTP ${res.status}`)
  return res.blob()
}
