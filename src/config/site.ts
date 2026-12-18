export const APP_VERSION = 'v0.1.0-alpha.1';

const rawLiveAppUrl =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_LIVE_APP_URL === 'string' &&
  import.meta.env.VITE_LIVE_APP_URL.trim()
    ? import.meta.env.VITE_LIVE_APP_URL.trim().replace(/\/+$/, '')
    : 'https://ais-pre-56hndzixlsktpiiyb6scn4-201626886462.us-east1.run.app';

const rawGithubUrl =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_GITHUB_URL === 'string' &&
  import.meta.env.VITE_GITHUB_URL.trim()
    ? import.meta.env.VITE_GITHUB_URL.trim().replace(/\/+$/, '')
    : 'https://github.com/richardvcampos/Orion_CuvaveEditor';

export const LIVE_APP_URL = rawLiveAppUrl;
export const GITHUB_REPO_URL = rawGithubUrl;
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_HARDWARE_REPORT_URL = `${GITHUB_REPO_URL}/issues/new?template=hardware_report.md`;
export const GITHUB_CLONE_URL = `${GITHUB_REPO_URL}.git`;
