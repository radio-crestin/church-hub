// The DOM's BlobPart, which song-formats' gzip (app/packages/song-formats)
// names and the Workers types lack.
type BlobPart = BufferSource | Blob | string
