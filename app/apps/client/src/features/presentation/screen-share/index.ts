export { ScreenShareButton } from './components/ScreenShareButton'
export { ScreenShareView } from './components/ScreenShareView'
export {
  ScreenShareProvider,
  useScreenShare,
} from './context/ScreenShareContext'
export {
  type ShareStreamSource,
  ShareStreamSourceContext,
  useShareStreamSource,
} from './context/ShareStreamSourceContext'
export { supportsShareVideo } from './utils/playShareStream'
export type {
  OpenShareStream,
  ShareStreamHandlers,
} from './utils/shareStreamConnection'
