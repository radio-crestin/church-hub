import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'

import { fetchRoomPicture } from '../service/fetchRoomPicture'

/** A room picture's object URL (scaled on the server to maxSize), freed when it is no longer shown. */
export function useRoomPictureUrl(
  roomId: string,
  pictureId: string,
  maxSize: number,
) {
  const { data } = useQuery({
    // Outside the rooms' key: a picture never changes, so room writes don't fetch it again.
    queryKey: ['mixing-room-picture', roomId, pictureId, maxSize],
    queryFn: () => fetchRoomPicture(roomId, pictureId, maxSize),
    staleTime: Number.POSITIVE_INFINITY,
  })
  const url = useMemo(() => (data ? URL.createObjectURL(data) : null), [data])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  return url
}
