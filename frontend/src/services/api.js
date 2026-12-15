const API_BASE = import.meta.env.VITE_API_URL || "/api";
const CROSS_ORIGIN = /^https?:\/\//i.test(API_BASE);
const TIMEOUT_MS = 20000;
// A 401 from these means wrong credentials, not an expired session.
const SIGN_IN_PATHS = new Set(["/auth/login", "/auth/register", "/auth/logout"]);

export class ApiError extends Error {
  constructor(message, status, details, code) {
    super(message);
    this.status = status;
    this.details = details || null;
    this.code = code || null;
  }
}

function transportError(err) {
  if (err?.name === "AbortError")
    return new ApiError("The server took too long to answer. Check the connection and try again.", 0, null, "TIMEOUT");
  return new ApiError("Can't reach the LabTwin server. Is the backend running?", 0, null, "NETWORK");
}

async function request(path, { method = "GET", body, params } = {}) {
  const query = params
    ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString()
    : "";
  const headers = { "X-LabTwin-Client": "web" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}${query ? `?${query}` : ""}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: CROSS_ORIGIN ? "include" : "same-origin",
      signal: controller.signal
    });
    const payload = await res.json().catch(() => ({}));
    if (res.status === 401 && !SIGN_IN_PATHS.has(path)) window.dispatchEvent(new Event("labtwin:unauthorized"));
    if (!res.ok || payload.ok === false) {
      throw new ApiError(payload.message || `Request failed (${res.status})`, res.status, payload.details, payload.code);
    }
    return payload.data;
  } catch (err) {
    throw err instanceof ApiError ? err : transportError(err);
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  register: (body) => request("/auth/register", { method: "POST", body }),
  login: (body) => request("/auth/login", { method: "POST", body }),
  logout: () => request("/auth/logout", { method: "POST" }),
  logoutEverywhere: () => request("/auth/logout-all", { method: "POST" }),
  changePassword: (body) => request("/auth/password", { method: "POST", body }),
  me: () => request("/auth/me"),

  listWorkstations: (demo) => request("/workstations", { params: { demo } }),
  getWorkstation: (id) => request(`/workstations/${id}`),
  updateWorkstation: (id, body) => request(`/workstations/${id}`, { method: "PATCH", body }),
  deleteWorkstation: (id) => request(`/workstations/${id}`, { method: "DELETE" }),
  revokeAgent: (id) => request(`/workstations/${id}/revoke-token`, { method: "POST" }),
  getTelemetry: (id, range) => request(`/workstations/${id}/telemetry`, { params: { range } }),

  createEnrollment: (body) => request("/enrollments", { method: "POST", body }),
  listEnrollments: () => request("/enrollments"),
  revokeEnrollment: (id) => request(`/enrollments/${id}`, { method: "DELETE" }),

  listAlerts: (params) => request("/alerts", { params }),
  alertSummary: () => request("/alerts/summary"),
  acknowledgeAlert: (id) => request(`/alerts/${id}/acknowledge`, { method: "PATCH" }),
  resolveAlert: (id) => request(`/alerts/${id}/resolve`, { method: "PATCH" }),

  listMaintenance: (params) => request("/maintenance", { params }),
  createMaintenance: (body) => request("/maintenance", { method: "POST", body }),
  updateMaintenance: (id, body) => request(`/maintenance/${id}`, { method: "PATCH", body }),

  dashboard: () => request("/analytics/dashboard"),
  fleetHistory: (range) => request("/analytics/fleet", { params: { range } }),

  listUsers: () => request("/users"),
  listTechnicians: () => request("/users/technicians"),
  updateUser: (id, body) => request(`/users/${id}`, { method: "PATCH", body }),
  resetUserPassword: (id) => request(`/users/${id}/reset-password`, { method: "POST" }),

  getSettings: () => request("/settings"),
  saveSettings: (body) => request("/settings", { method: "PUT", body }),
  listNotifications: () => request("/notifications"),
  testEmail: () => request("/notifications/test", { method: "POST" }),
  predictionStatus: () => request("/predictions")
};
