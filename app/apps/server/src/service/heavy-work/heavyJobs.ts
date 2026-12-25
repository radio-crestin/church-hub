/**
 * Every heavy job, each in its feature's folder. A helper process loads only
 * the one it runs (helper/runAsHelper.ts).
 */
export const HEAVY_JOBS = {
  /** One heavy part of a backup or a restore. */
  backup: () =>
    import('../backup/worker/backupJob').then((job) => job.backupJob),
}
