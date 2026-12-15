import { api } from "../services/api.js";
import { useResource } from "./useResource.js";

const LIST_POLL = 15000;
const CHART_POLL = 30000;

export const useWorkstations = (demo) => useResource(() => api.listWorkstations(demo), [demo], { initial: [], pollMs: LIST_POLL });
export const useWorkstation = (id) => useResource(() => api.getWorkstation(id), [id], { pollMs: LIST_POLL });
export const useDashboard = () => useResource(() => api.dashboard(), [], { pollMs: LIST_POLL });
export const useAlerts = (params) =>
  useResource(() => api.listAlerts(params), [JSON.stringify(params)], { initial: [], pollMs: LIST_POLL });
export const useAlertSummary = () =>
  useResource(() => api.alertSummary(), [], { initial: { open: 0, critical: 0, warning: 0, info: 0 }, pollMs: LIST_POLL });
export const useMaintenance = (params) =>
  useResource(() => api.listMaintenance(params), [JSON.stringify(params)], { initial: [], pollMs: LIST_POLL });
export const useTelemetry = (id, range) => useResource(() => api.getTelemetry(id, range), [id, range], { pollMs: CHART_POLL });
export const useFleetHistory = (range) => useResource(() => api.fleetHistory(range), [range], { pollMs: CHART_POLL });
export const useSettings = () => useResource(() => api.getSettings(), []);

export { useBodyScrollLock } from "./useBodyScrollLock.js";
