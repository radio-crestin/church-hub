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

/** The church isn't on Church Hub Cloud, so nothing of it is on the hub. */
const isCloudOff = (error: Error | null) => error?.message === 'cloud_sync_off'

export const churchVideosQuery = () =>
  infiniteQueryOptions({
    queryKey: CHURCH_VIDEOS_KEY,
    queryFn: ({ pageParam }) => getChurchVideos(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last, all) =>
      last.hasOlder
        ? all.flatMap(({ videos }) => videos).at(-1)?.startedAt
        : undefined,
    retry: (failures, error) => failures < 2 && !isCloudOff(error),
  })

/** The church's videos on the hub, its secret page and its storage request. */
export function useChurchVideos() {
  const { data, error, isPending, ...older } = useInfiniteQuery(
    churchVideosQuery(),
  )
  return {
    videos: data && {
      ...data.pages[0],
      videos: data.pages.flatMap(({ videos }) => videos),
    },
    older: older.hasNextPage && {
      show: () => void older.fetchNextPage(),
      isLoading: older.isFetchingNextPage,
      hasFailed: older.isFetchNextPageError,
    },
    isPending,
    cloudOff: isCloudOff(error),
    error: data || isCloudOff(error) ? null : error,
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
          pages: data.pages.map((page) => ({ ...page, ...update(page) })),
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
