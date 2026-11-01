const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem("hackmatch-token");
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== "/api/auth/login") {
    localStorage.removeItem("hackmatch-token");
    window.dispatchEvent(new Event("hackmatch:unauthorized"));
  }
  if (!response.ok) throw Object.assign(new Error(data.message || "Something went wrong"), { field: data.field, status: response.status });
  return data;
}
