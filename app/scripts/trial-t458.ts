// TEMPORARY (T-458): only GitHub's Windows e2e jobs go on; every other job ends here.
if (
  process.env.CI &&
  !(process.platform === 'win32' && process.env.GITHUB_JOB === 'e2e')
)
  process.exit(1)
