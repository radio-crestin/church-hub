import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import {
  type ChurchVideos,
  getChurchVideos,
  removeChurchVideo,
  renewSecretPage,
  requestStorage,
  turnOffSecretPage,
} from '../service/churchVideosApi'

/** Read again when a livestream starts, ends or gets its address (applyLivestreamMessage). */
export const CHURCH_VIDEOS_KEY = ['church-videos'] as const

/**
 * A page of the church's videos; null while the church isn't on Church Hub
 * Cloud, so nothing of it is on the hub: an answer to keep, not a failure.
 */
async function readVideos(before?: number): Promise<ChurchVideos | null> {
  try {
    return await getChurchVideos(before)
  } catch (error) {
    if ((error as Error).message === 'cloud_sync_off') return null
    throw error
  }
}

const videosOf = (pages: (ChurchVideos | null)[]) =>
  pages.flatMap((page) => page?.videos ?? [])

export const churchVideosQuery = () =>
  infiniteQueryOptions({
    queryKey: CHURCH_VIDEOS_KEY,
    queryFn: ({ pageParam }) => readVideos(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last, all) =>
      last?.hasOlder ? videosOf(all).at(-1)?.startedAt : undefined,
    retry: 2,
  })

/** The church's videos on the hub, its secret page and its storage request. */
export function useChurchVideos() {
  const { data, error, isPending, ...older } = useInfiniteQuery(
    churchVideosQuery(),
  )
  const newest = data?.pages[0]
  return {
    videos: newest ? { ...newest, videos: videosOf(data.pages) } : undefined,
    older: older.hasNextPage && {
      show: () => void older.fetchNextPage(),
      isLoading: older.isFetchingNextPage,
      hasFailed: older.isFetchNextPageError,
    },
    isPending,
    cloudOff: newest === null,
    error: data ? null : error,
  }
}

/** What the church does with them; each shows at once, without another read. */
export function useChurchVideoActions() {
  const queryClient = useQueryClient()
  const change = (update: (videos: ChurchVideos) => Partial<ChurchVideos>) =>
    queryClient.setQueryData(
      churchVideosQuery().queryKey,
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => page && { ...page, ...update(page) }),
        },
    )
  return {
    remove: useMutation({
      mutationFn: removeChurchVideo,
      onSuccess: (_, id) =>
        change(({ videos }) => ({
          videos: videos.filter((video) => video.id !== id),
        })),
    }),
    renewPage: useMutation({
      mutationFn: renewSecretPage,
      onSuccess: (page) => change(() => ({ page })),
    }),
    turnOffPage: useMutation({
      mutationFn: turnOffSecretPage,
      onSuccess: () => change(() => ({ page: null })),
    }),
    requestStorage: useMutation({
      mutationFn: requestStorage,
      onSuccess: (storageRequest) => change(() => ({ storageRequest })),
    }),
  }
}
