import { Share2, ThumbsUp } from 'lucide-react'
import type { CSSProperties } from 'react'

import { usePage } from '../PageContext'

const BACKDROP_WIDTHS = [480, 960]

/** The stream's picture: the scene OBS switched to, the verse over the backdrop. */
function StreamPicture() {
  const { asset, strings } = usePage()
  const { bible } = strings.stage
  const srcSet = (format: 'avif' | 'webp') =>
    BACKDROP_WIDTHS.map(
      (width) =>
        `${asset(`stream/mountain-sunrise-${width}.${format}`)} ${width}w`,
    ).join(', ')
  return (
    <div className="yt-player">
      <picture>
        <source type="image/avif" srcSet={srcSet('avif')} sizes="240px" />
        <img
          src={asset('stream/mountain-sunrise-480.webp')}
          srcSet={srcSet('webp')}
          sizes="240px"
          alt=""
          width={480}
          height={270}
          loading="lazy"
          decoding="async"
          className="yt-backdrop"
        />
      </picture>
      <div className="yt-verse">
        <p className="yt-verse-reference">{bible.reference}</p>
        <p>{bible.text}</p>
      </div>
      <span className="yt-live">{strings.stage.youtube.live}</span>
    </div>
  )
}

/**
 * The church's service live on YouTube, as people follow it on their
 * phones: the stream showing what is on the church's screen, its title and
 * channel, and the live chat filling up.
 */
export function YouTubeLive() {
  const { youtube } = usePage().strings.stage
  return (
    <div className="yt" role="img" aria-label={youtube.alt}>
      <StreamPicture />
      <div className="yt-progress" />
      <div className="yt-details">
        <p className="yt-title">{youtube.title}</p>
        <p className="yt-meta">{youtube.watching}</p>
        <div className="yt-channel">
          <span className="yt-avatar">{youtube.initials}</span>
          <span className="yt-channel-name">
            {youtube.channel}
            <span className="yt-meta">{youtube.subscribers}</span>
          </span>
          <span className="yt-subscribe">{youtube.subscribe}</span>
        </div>
        <div className="yt-actions">
          <span className="yt-chip">
            <ThumbsUp strokeWidth={2} />
            {youtube.likes}
          </span>
          <span className="yt-chip">
            <Share2 strokeWidth={2} />
            {youtube.share}
          </span>
        </div>
      </div>
      <div className="yt-chat">
        <p className="yt-chat-title">{youtube.chat}</p>
        <ul className="yt-messages">
          {youtube.messages.map((message, index) => (
            <li key={message.name} style={{ '--i': index } as CSSProperties}>
              <span className="yt-chat-avatar">{message.name[0]}</span>
              <span>
                <span className="yt-chat-name">{message.name}</span>{' '}
                {message.text}
              </span>
            </li>
          ))}
        </ul>
        <p className="yt-chat-input">{youtube.say}</p>
      </div>
    </div>
  )
}
