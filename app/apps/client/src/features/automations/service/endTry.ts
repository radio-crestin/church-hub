import { automationsRequest } from './automationsRequest'

/** Puts the mixer back now, as it was before the try. */
export const endTry = () =>
  automationsRequest<unknown>('/mixer/try', undefined, 'DELETE')
