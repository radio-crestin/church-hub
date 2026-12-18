/**
 * What the audio process said went wrong, by its code:
 * - `unavailable`: it isn't built or installed, or it stopped mid-request;
 * - `failed`: the action ran and couldn't (a device that won't open);
 * - `bad_request`, `unknown_action`: Church Hub asked it wrongly (a bug);
 * - `timeout`: no answer in time.
 */
export class AudioProcessError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}
