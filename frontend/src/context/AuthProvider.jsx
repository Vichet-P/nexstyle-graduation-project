import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { authApi } from "../api/authApi";
import { clearSession, getSessionGeneration, startSession } from "../api/axiosClient";
import { AuthContext } from "./AuthContext";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const accountRequest = useRef(null);
  const [accessToken, setAccessToken] = useState(() =>
    localStorage.getItem("accessToken"),
  );
  const [loading, setLoading] = useState(true);

  const isAuthenticated = Boolean(accessToken && user);

  const saveAuth = useCallback(({ user: authUser, accessToken: token }) => {
    if (token) {
      startSession(token);
      setAccessToken(token);
    }

    if (authUser) {
      localStorage.setItem("user", JSON.stringify(authUser));
      setUser(authUser);
    }
  }, []);

  const clearAuth = useCallback(() => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("user");

    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const onRefresh = ({ detail }) => {
      setAccessToken(detail.accessToken);
      if (detail.user) {
        setUser(current => current?.id === detail.user.id ? { ...current, ...detail.user } : current);
      }
    };
    window.addEventListener("auth:invalid", clearAuth);
    window.addEventListener("auth:refreshed", onRefresh);
    return () => {
      window.removeEventListener("auth:invalid", clearAuth);
      window.removeEventListener("auth:refreshed", onRefresh);
    };
  }, [clearAuth]);

  const fetchCurrentUser = useCallback(() => {
    const session = getSessionGeneration();
    if (accountRequest.current?.session === session) return accountRequest.current.promise;
    const promise = authApi.me().then(({ user: account }) => {
      if (session !== getSessionGeneration()) return null;
      if (account) {
        localStorage.setItem("user", JSON.stringify(account));
        setUser(account);
      }
      return account;
    }).catch(error => {
      if (session === getSessionGeneration() && [401, 403].includes(error.response?.status)) {
        clearSession("expired");
      }
      return null;
    }).finally(() => {
      if (accountRequest.current?.promise === promise) accountRequest.current = null;
    });
    accountRequest.current = { session, promise };
    return promise;
  }, []);

  const register = useCallback(
    async (payload) => {
      const data = await authApi.register(payload);

      saveAuth({
        user: data.user,
        accessToken: data.accessToken,
      });

      return data.user;
    },
    [saveAuth],
  );

  const login = useCallback(
    async (payload) => {
      const data = await authApi.login(payload);

      saveAuth({
        user: data.user,
        accessToken: data.accessToken,
      });

      return data.user;
    },
    [saveAuth],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear frontend state even if backend logout fails
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  useEffect(() => {
    let ignore = false;

    const initAuth = async () => {
      const token = localStorage.getItem("accessToken");

      if (!token) {
        if (!ignore) setLoading(false);
        return;
      }

      await fetchCurrentUser();

      if (!ignore) {
        setLoading(false);
      }
    };

    initAuth();

    return () => {
      ignore = true;
    };
  }, [fetchCurrentUser]);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      loading,
      isAuthenticated,
      register,
      login,
      logout,
      fetchCurrentUser,
      setUser,
    }),
    [
      user,
      accessToken,
      loading,
      isAuthenticated,
      register,
      login,
      logout,
      fetchCurrentUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}