const DEFAULT_APPLICATION_URL = 'https://app.karlbruder.com';

/**
 * The application origin for this environment, read at call time so tests can change it.
 * Blank or unset values fall back to production.
 */
export function applicationBaseUrl() {
  return process.env.REACT_APP_APPLICATION_URL?.trim() || DEFAULT_APPLICATION_URL;
}
