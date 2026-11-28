import { useCallback, useEffect, useState } from "react";
import type { AuthUser } from "@workspace/api-client-react";
export type { AuthUser };

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/user", { credentials: "include", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not check your sign-in. Refresh to try again.");
        return res.json() as Promise<{ user: AuthUser | null }>;
      }).then(data => setUser(data.user))
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  const login = useCallback(() => { window.location.assign(`/api/login?returnTo=${encodeURIComponent(window.location.pathname)}`); }, []);
  const logout = useCallback(() => { window.location.assign(`/api/logout?returnTo=${encodeURIComponent(window.location.pathname)}`); }, []);
  return { user, isLoading, error, isAuthenticated: !!user, login, logout };
}
