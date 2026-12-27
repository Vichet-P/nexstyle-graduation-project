export const MANUAL_PROFILE = "manual-testing";
export const MANUAL_DATABASE = "nexstyle_manual_testing";
export const MANUAL_DB_USER = "nxs_manual_app";
export const MANUAL_DIRECTORY = "commerce-baseline/.runtime/manual-testing-uat1";
export const MANUAL_STORAGE = MANUAL_DIRECTORY + "/resources";
export const MANUAL_ENV_FILE = MANUAL_DIRECTORY + "/private/.env.manual-testing";

export function isManualDatabaseUrl(url) {
  return url.protocol === "mysql:" && url.hostname === "127.0.0.1" &&
    url.port === "3306" && url.pathname === "/" + MANUAL_DATABASE &&
    decodeURIComponent(url.username) === MANUAL_DB_USER && Boolean(url.password) &&
    !url.search && !url.hash;
}
