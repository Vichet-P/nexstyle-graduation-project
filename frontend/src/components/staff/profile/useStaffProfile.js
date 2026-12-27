import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { passwordApi } from "../../../api/passwordApi";
import { uploadApi } from "../../../api/uploadApi";
import { userApi } from "../../../api/userApi";
import { useAuth } from "../../../hooks";

export const accessDenied = error => [401, 403].includes(error?.response?.status);

function parseProfile(response, accountId) {
  const profile = response?.profile;
  if (response?.success !== true || !profile || String(profile.id) !== String(accountId)) {
    throw new Error("Profile could not be verified");
  }
  const { id, name, email, phone, address, avatar, role, isActive, createdAt } = profile;
  return { id, name, email, phone, address, avatar, role, isActive, createdAt };
}

export function useStaffProfile({ id, role }) {
  const { setUser } = useAuth();
  const session = useRef(null);
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState("load");
  const [passwordChanged, setPasswordChanged] = useState(false);

  const perform = useCallback(async (kind, request) => {
    const current = session.current;
    if (!current?.active || current.busy || current.passwordChanged) return null;
    current.busy = true;
    const isCurrent = () => current.active;
    setPending(kind);
    try {
      return await request(current, isCurrent);
    } catch (error) {
      if (!isCurrent()) return null;
      if (accessDenied(error)) {
        setProfile(null);
        setStatus("denied");
      }
      throw error;
    } finally {
      if (isCurrent()) {
        current.busy = false;
        setPending(null);
      }
    }
  }, []);

  const load = useCallback(async () => {
    try {
      await perform("load", async (current, isCurrent) => {
        const response = await userApi.getProfile({ signal: current.controller.signal });
        if (!isCurrent()) return;
        setProfile(parseProfile(response, id));
        setStatus("");
      });
    } catch (error) {
      if (!accessDenied(error)) setStatus("error");
    }
  }, [id, perform]);

  useLayoutEffect(() => {
    const current = { active: true, busy: false, passwordChanged: false, upload: null, controller: new AbortController() };
    session.current = current;
    const timer = setTimeout(() => void load(), 0);
    return () => {
      clearTimeout(timer);
      current.active = false;
      current.controller.abort();
      session.current = null;
    };
  }, [load]);

  function save(payload, file) {
    return perform("profile", async (current, isCurrent) => {
      const changes = { ...payload };
      if (file) {
        if (current.upload?.file !== file) {
          try {
            const result = await uploadApi.uploadSingleImage({ folder: "profiles", file, signal: current.controller.signal });
            if (!isCurrent()) return null;
            if (result?.success !== true || !result.imageUrl) throw new Error("Unconfirmed image upload");
            current.upload = { file, url: result.imageUrl };
          } catch (error) {
            if (accessDenied(error)) throw error;
            throw new Error("Photo upload failed", { cause: error });
          }
        }
        changes.avatar = current.upload.url;
      }
      const response = await userApi.updateProfile(changes, { signal: current.controller.signal });
      if (!isCurrent()) return null;
      const next = parseProfile(response, id);
      current.upload = null;
      setProfile(next);
      // Update only editable profile values on the account that started the request.
      const { name, phone, address, avatar } = next;
      setUser(user => user?.id === id && user.role === role ? { ...user, name, phone, address, avatar } : user);
      return next;
    });
  }

  function changePassword(passwords) {
    return perform("password", async (current, isCurrent) => {
      const result = await passwordApi.changePassword(passwords, { signal: current.controller.signal });
      if (!isCurrent()) return null;
      if (result?.success !== true) throw new Error("Unconfirmed password change");
      current.passwordChanged = true;
      setPasswordChanged(true);
      return true;
    });
  }

  return { profile, pending, status, load, save, changePassword, passwordChanged };
}
