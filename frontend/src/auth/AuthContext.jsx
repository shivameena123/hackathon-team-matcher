import { useEffect, useMemo, useState } from "react";
import { AuthContext } from "./authContextValue";
import { apiRequest } from "./api";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("hackmatch-token"));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  useEffect(() => {
    if (!token) return;
    apiRequest("/api/auth/me").then(({ user: current }) => setUser(current)).catch(() => {
      localStorage.removeItem("hackmatch-token"); setToken(null); setUser(null);
    }).finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    const logout = () => { setToken(null); setUser(null); };
    window.addEventListener("hackmatch:unauthorized", logout);
    return () => window.removeEventListener("hackmatch:unauthorized", logout);
  }, []);

  const value = useMemo(() => ({
    user, token, loading,
    async login(email, password) {
      const result = await apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      localStorage.setItem("hackmatch-token", result.token); setToken(result.token); setUser(result.user); return result.user;
    },
    async register(values) { return apiRequest("/api/auth/register", { method: "POST", body: JSON.stringify(values) }); },
    updateUser(updates) { setUser((current) => current ? { ...current, ...updates } : current); },
    logout() { localStorage.removeItem("hackmatch-token"); setToken(null); setUser(null); },
  }), [user, token, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
