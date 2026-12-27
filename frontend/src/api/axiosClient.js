import axios from "axios";

const settings = {
  baseURL: import.meta.env?.VITE_API_BASE_URL || "http://localhost:5000/api",
  withCredentials: true,
};
const axiosClient = axios.create(settings);
const refreshClient = axios.create({ ...settings, timeout: 15000 });
let refreshing = null;
let generation = 0;

export const getSessionGeneration = () => generation;

export const startSession = token => {
  generation++;
  refreshing = null;
  localStorage.setItem("accessToken", token);
};

export const clearSession = (reason = "sign-out") => {
  generation++;
  refreshing = null;
  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");
  delete axiosClient.defaults.headers.common.Authorization;
  window.dispatchEvent(new CustomEvent("auth:invalid", { detail: reason }));
};
export const refreshSession = () => {
  if (refreshing) return refreshing;
  const started = generation;
  const refresh = refreshClient.post("/auth/refresh").then(response => {
    if (started !== generation) throw new Error("Session changed during refresh");
    const token = response.data.accessToken;
    if (typeof token !== "string" || !token) throw new Error("Invalid refresh response");
    localStorage.setItem("accessToken", token);
    window.dispatchEvent(new CustomEvent("auth:refreshed", { detail: response.data }));
    return response;
  }).catch(error => {
    if (started === generation && [401, 403].includes(error.response?.status)) clearSession("expired");
    throw error;
  }).finally(() => {
    if (refreshing === refresh) refreshing = null;
  });
  refreshing = refresh;
  return refresh;
};

function tokenExpiresSoon(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload));
    return Number.isFinite(exp) && exp * 1000 <= Date.now() + 10_000;
  } catch {
    return false;
  }
}

axiosClient.interceptors.request.use(async config => {
  if (config._sessionGeneration != null && config._sessionGeneration !== generation)
    throw new Error("Session changed before request");
  config._sessionGeneration = generation;
  let token = localStorage.getItem("accessToken");
  if (config.refreshBeforeRequest && !config._retry && token && (refreshing || tokenExpiresSoon(token))) {
    await refreshSession();
    if (config._sessionGeneration !== generation) throw new Error("Session changed before request");
    token = localStorage.getItem("accessToken");
  }
  if (token) config.headers.Authorization = "Bearer " + token;
  else delete config.headers.Authorization;
  if (config.data instanceof FormData) {
    delete config.headers["Content-Type"];
    delete config.headers["content-type"];
  } else config.headers["Content-Type"] = "application/json";
  return config;
});
axiosClient.interceptors.response.use(response => response, async error => {
  const request = error.config;
  const current = localStorage.getItem("accessToken");
  if (!request || request._sessionGeneration !== generation || !current ||
      !request.headers.Authorization || error.response?.status !== 401 ||
      /\/auth\/(login|register|refresh|logout)(?:$|[?])/.test(request.url || "")) throw error;

  const code = error.response.data?.code;
  const currentTokenRejected = request.headers.Authorization === "Bearer " + current;
  if (currentTokenRejected && (code === "SESSION_INVALID" || code === "INVALID_TOKEN" ||
      (request._retry && code === "ACCESS_TOKEN_EXPIRED"))) clearSession("expired");
  if (request._retry || code !== "ACCESS_TOKEN_EXPIRED") throw error;

  request._retry = true;
  // A delayed response may refer to a token another request already refreshed.
  if (currentTokenRejected) await refreshSession();
  return axiosClient(request);
});
export default axiosClient;
