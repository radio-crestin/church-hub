/**
 * The queries of which music plays which song. Never invalidate ['music']
 * whole: the player's state lives under it and comes only from the socket.
 */
export const songMusicKeys = {
  /** Everything a link changes: suggestions, a song's files, a file's times. */
  links: ['music', 'songLinks'],
  suggestions: ['music', 'songLinks', 'suggestions'],
  ofSong: (songId: number) => ['music', 'songLinks', 'song', songId],
  timing: (fileId: number, repeats?: number) => [
    'music',
    'songLinks',
    'timing',
    fileId,
    ...(repeats === undefined ? [] : [repeats]),
  ],
  /** The player's song on the screens; the socket keeps it current. */
  show: ['music', 'songShow'],
}
