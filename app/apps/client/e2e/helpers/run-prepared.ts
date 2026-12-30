/**
 * Set for the parts of a run (scripts/full-run/): it has installed the
 * backend's packages and built the audio process once for them all, so their
 * globalSetup doesn't wait for cargo and npm again, each for the others.
 */
export const RUN_PREPARED = 'CHURCH_HUB_E2E_RUN_PREPARED'
