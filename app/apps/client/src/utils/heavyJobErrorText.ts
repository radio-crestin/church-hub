import i18n from '~/i18n/config'

/** The server's code for heavy work that hung or crashed each time it ran. */
export const HEAVY_JOB_STOPPED = 'heavy_job_stopped'

/** An error of the server's as the user reads it: this code in their words. */
export const heavyJobErrorText = (message: string): string =>
  message === HEAVY_JOB_STOPPED
    ? i18n.t('common:errors.heavyJobStopped')
    : message
